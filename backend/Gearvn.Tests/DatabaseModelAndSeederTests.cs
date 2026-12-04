using Gearvn.Core.Constants;
using Gearvn.Core.Entities;
using Gearvn.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata;
using Microsoft.Extensions.Logging.Abstractions;

namespace Gearvn.Tests;

public class DatabaseModelAndSeederTests
{
    [Fact]
    public void AppDbContext_RegistersAll22Entities_WithExpectedIndexesAndNoMultipleCascadePaths()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseSqlServer("Server=.;Database=GearvnModelCheck;Trusted_Connection=True;TrustServerCertificate=True;")
            .Options;

        using var db = new AppDbContext(options);
        var model = db.Model;
        var entityTypes = model.GetEntityTypes().ToList();

        Assert.Equal(22, entityTypes.Count);

        var expectedClrTypes = new[]
        {
            typeof(User),
            typeof(Address),
            typeof(Category),
            typeof(Product),
            typeof(ProductVariant),
            typeof(ProductImage),
            typeof(Review),
            typeof(CustomComponentGroup),
            typeof(CustomComponent),
            typeof(SavedConfiguration),
            typeof(Cart),
            typeof(CartItem),
            typeof(Voucher),
            typeof(Order),
            typeof(PaymentTransaction),
            typeof(OrderItem),
            typeof(OrderStatusHistory),
            typeof(Showroom),
            typeof(ExperienceStation),
            typeof(StationBlockedSlot),
            typeof(ExperienceBooking),
            typeof(BookingItem)
        };

        foreach (var clrType in expectedClrTypes)
        {
            Assert.NotNull(model.FindEntityType(clrType));
        }

        // Verify filtered unique indexes
        var userEntity = model.FindEntityType(typeof(User))!;
        var googleSubIndex = userEntity.GetIndexes()
            .Single(i => i.Properties.Select(p => p.Name).SequenceEqual(["GoogleSub"]));
        Assert.True(googleSubIndex.IsUnique);
        Assert.Equal("[GoogleSub] IS NOT NULL", googleSubIndex.GetFilter());

        var orderEntity = model.FindEntityType(typeof(Order))!;
        var sepayIndex = orderEntity.GetIndexes()
            .Single(i => i.Properties.Select(p => p.Name).SequenceEqual(["SepayTransactionId"]));
        Assert.True(sepayIndex.IsUnique);
        Assert.Equal("[SepayTransactionId] IS NOT NULL", sepayIndex.GetFilter());

        var cartEntity = model.FindEntityType(typeof(Cart))!;
        var cartUserIndex = cartEntity.GetIndexes()
            .Single(i => i.Properties.Select(p => p.Name).SequenceEqual(["UserId"]));
        Assert.True(cartUserIndex.IsUnique);
        Assert.Equal("[UserId] IS NOT NULL", cartUserIndex.GetFilter());

        // Verify Product computed columns and indexes
        var productEntity = model.FindEntityType(typeof(Product))!;
        Assert.False(string.IsNullOrWhiteSpace(productEntity.FindProperty(nameof(Product.SpecLayout))!.GetComputedColumnSql()));
        Assert.False(string.IsNullOrWhiteSpace(productEntity.FindProperty(nameof(Product.SpecSwitchType))!.GetComputedColumnSql()));
        Assert.False(string.IsNullOrWhiteSpace(productEntity.FindProperty(nameof(Product.SpecWeightG))!.GetComputedColumnSql()));

        // Verify NoAction on cascade-conflict FKs to avoid SQL Server Error 1785
        var bookingEntity = model.FindEntityType(typeof(ExperienceBooking))!;
        Assert.All(bookingEntity.GetForeignKeys(), fk => Assert.Equal(DeleteBehavior.NoAction, fk.DeleteBehavior));
    }

    [Fact]
    public async Task GearvnDbSeeder_IsIdempotent_AndSeedsExpectedVndCatalogAndShowrooms()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase($"GearvnSeederTest_{Guid.NewGuid()}")
            .Options;

        await using var db = new AppDbContext(options);

        // Run 1
        await GearvnDbSeeder.SeedAsync(db, NullLogger.Instance);
        // Run 2 (must remain idempotent)
        await GearvnDbSeeder.SeedAsync(db, NullLogger.Instance);

        Assert.Equal(3, await db.Users.CountAsync());
        Assert.Equal(5, await db.Categories.CountAsync());
        Assert.Equal(10, await db.Products.CountAsync());
        Assert.Equal(2, await db.Showrooms.CountAsync());
        Assert.Equal(6, await db.ExperienceStations.CountAsync());
        Assert.Equal(2, await db.Vouchers.CountAsync());

        Assert.True(await db.ProductVariants.CountAsync() >= 18);
        Assert.Equal(66, await db.ProductImages.CountAsync());
        Assert.True(await db.CustomComponentGroups.CountAsync() >= 14);
        Assert.True(await db.CustomComponents.CountAsync() >= 45);

        var admin = await db.Users.SingleAsync(u => u.Email == "admin@gearvn.vn");
        Assert.Equal(RoleNames.Admin, admin.Role);
        Assert.True(BCrypt.Net.BCrypt.Verify("Admin@123!", admin.PasswordHash));

        var arc01 = await db.Products.SingleAsync(p => p.Slug == "gearvn-arc-01");
        Assert.Equal(21_900_000L, arc01.BasePrice);
        Assert.Equal("HEADPHONE_ARC", arc01.Model3DType);
        Assert.True(arc01.IsCustomizable3D);

        var k75 = await db.Products.SingleAsync(p => p.Slug == "gearvn-k75-pro");
        Assert.Equal(4_290_000L, k75.BasePrice);
        Assert.Equal("KEYBOARD_75", k75.Model3DType);

        var gearvn10 = await db.Vouchers.SingleAsync(v => v.Code == "GEARVN10");
        Assert.Equal("PERCENT", gearvn10.DiscountType);
        Assert.Equal(1_500_000L, gearvn10.MaxDiscount);
    }
}
