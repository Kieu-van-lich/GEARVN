using Gearvn.Core.DTOs.Catalog;
using Gearvn.Core.DTOs.Commerce;
using Gearvn.Core.Entities;
using Gearvn.Core.Validation;
using Gearvn.Infrastructure.Data;
using Gearvn.Infrastructure.Services.Catalog;
using Gearvn.Infrastructure.Services.Commerce;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;

namespace Gearvn.Tests;

public class SqlServerIsolatedIntegrationTests
{
    [Fact]
    public async Task SqlServerIsolated_Migrations_Seeder_SearchPaging_UniqueConstraint_AndAtomicStock()
    {
        var dbName = $"GearvnIsolatedTest_{Guid.NewGuid():N}";
        var connStr = $"Server=(localdb)\\MSSQLLocalDB;Database={dbName};Trusted_Connection=True;TrustServerCertificate=True;MultipleActiveResultSets=True;";
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseSqlServer(connStr)
            .Options;

        await using var db = new AppDbContext(options);
        try
        {
            // 1. Apply ALL EF Core migrations cleanly on real SQL Server (verifies zero Error 1785 / schema failures)
            await db.Database.MigrateAsync();

            // 2. Seed twice (must be idempotent)
            await GearvnDbSeeder.SeedAsync(db, NullLogger.Instance);
            await GearvnDbSeeder.SeedAsync(db, NullLogger.Instance);
            Assert.Equal(10, await db.Products.CountAsync());
            Assert.Equal(5, await db.Categories.CountAsync());

            // 3. Verify unique constraint on OrderIdempotencyRecords(ScopeKey, IdempotencyKey)
            db.OrderIdempotencyRecords.Add(new OrderIdempotencyRecord
            {
                ScopeKey = "test:scope",
                IdempotencyKey = "dup-key-1",
                PayloadHash = "aaa",
                RequestEnvelopeHash = "bbb",
                Status = "COMPLETED"
            });
            await db.SaveChangesAsync();

            db.OrderIdempotencyRecords.Add(new OrderIdempotencyRecord
            {
                ScopeKey = "test:scope",
                IdempotencyKey = "dup-key-1",
                PayloadHash = "ccc",
                RequestEnvelopeHash = "ddd",
                Status = "COMPLETED"
            });
            await Assert.ThrowsAsync<DbUpdateException>(() => db.SaveChangesAsync());
            db.ChangeTracker.Clear();

            // 4. Seed 260 extra products & verify real SQL Server Vietnamese search + OFFSET/FETCH paging
            var kbCat = await db.Categories.FirstAsync(c => c.Slug == "ban-phim-co");
            var now = DateTime.UtcNow;
            for (var i = 1; i <= 260; i++)
            {
                db.Products.Add(new Product
                {
                    CategoryId = kbCat.Id,
                    Slug = $"sql-kb-{i:D3}",
                    Name = $"Bàn phím cơ SQL {i:D3}",
                    Brand = "SqlTest",
                    BasePrice = 600_000L + i * 1_000L,
                    Status = "ACTIVE",
                    CreatedAt = now.AddMinutes(-i),
                    SearchNormalized = VietnameseSearchNormalizer.BuildProductSearchText(
                        $"Bàn phím cơ SQL {i:D3}", $"sql-kb-{i:D3}", "SqlTest", kbCat.Name, kbCat.Slug, null, null)
                });
            }
            await db.SaveChangesAsync();

            var catalog = new CatalogService(db);
            var pNoDiac = await catalog.GetProductsAsync(new ProductListQuery { Search = "ban phim", Page = 1, PageSize = 50 });
            var pDiac = await catalog.GetProductsAsync(new ProductListQuery { Search = "bàn phím", Page = 1, PageSize = 50 });
            Assert.Equal(pNoDiac.TotalItems, pDiac.TotalItems);
            Assert.True(pNoDiac.TotalItems >= 262);
            var p6 = await catalog.GetProductsAsync(new ProductListQuery { Search = "sql kb", SortBy = "price_asc", Page = 6, PageSize = 50 });
            Assert.Equal(260, p6.TotalItems);
            Assert.Equal(10, p6.Items.Count);

            // 5. Atomic concurrent last-item checkout on real SQL Server (StockQty = 1 -> 1 succeeds, 1 gets 409)
            var testVariant = await db.ProductVariants.FirstAsync(v => v.Sku == "GVN-PADOBS-BLK");
            testVariant.StockQty = 1;
            await db.SaveChangesAsync();
            var variantId = testVariant.Id;

            var config = new ConfigurationBuilder()
                .AddInMemoryCollection(new Dictionary<string, string?>
                {
                    ["Shipping:FreeShippingThresholdVnd"] = "1000000",
                    ["Shipping:StandardFeeVnd"] = "30000",
                    ["Jwt:SecretKey"] = "gearvn-super-secret-test-signing-key-2026-min-32-bytes!"
                })
                .Build();
            var tokenSvc = new OrderTrackingTokenService(config);

            var tasks = Enumerable.Range(1, 2).Select(async idx =>
            {
                await using var concurrentDb = new AppDbContext(options);
                var orderSvc = new OrderService(concurrentDb, config, tokenSvc);
                return await orderSvc.CreateOrderAsync(
                    userId: null,
                    headerSessionToken: null,
                    new CreateOrderRequest
                    {
                        ShippingAddress = new ShippingAddressDto
                        {
                            ReceiverName = $"Buyer {idx}",
                            Phone = "0901234567",
                            ProvinceCity = "TP.HCM",
                            District = "Quan 1",
                            Ward = "Ben Nghe",
                            StreetDetail = $"{idx} Le Loi"
                        },
                        GuestEmail = $"sqlbuyer{idx}@gearvn.vn",
                        PaymentMethod = "COD",
                        Items = [new CreateOrderItemRequest { VariantId = variantId, Quantity = 1 }]
                    },
                    idempotencyKey: $"sql-race-{idx}");
            });

            var results = await Task.WhenAll(tasks);
            Assert.Single(results, r => r.Succeeded);
            Assert.Single(results, r => !r.Succeeded && r.StatusCode == 409);

            await using var verifyDb = new AppDbContext(options);
            var finalStock = await verifyDb.ProductVariants.Where(v => v.Id == variantId).Select(v => v.StockQty).SingleAsync();
            Assert.Equal(0, finalStock);
        }
        finally
        {
            await db.Database.EnsureDeletedAsync();
        }
    }
}
