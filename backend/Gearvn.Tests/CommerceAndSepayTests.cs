using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Gearvn.Core.DTOs.Auth;
using Gearvn.Core.DTOs.Commerce;
using Gearvn.Core.Entities;
using Gearvn.Infrastructure.Data;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Logging.Abstractions;

namespace Gearvn.Tests;

public class CommerceAndSepayTests
{
    private const string TestWebhookApiKey = "test-sepay-secret-key-2026";
    private const string TestSandboxWebhookApiKey = "test-sepay-sandbox-secret-2026";
    private const string TestAccountNumber = "0123456789";
    private const string TestSandboxAccountNumber = "0000000001";
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    [Fact]
    public async Task Cart_GuestSessionAddUpdateDeleteAndMergeOnLogin_WorksEndToEnd()
    {
        using var factory = await CreateSeededFactoryAsync();
        using var guestClient = factory.CreateClient();
        const string sessionId = "guest-session-alpha-01";
        guestClient.DefaultRequestHeaders.Add("X-Cart-Session", sessionId);

        Guid m1VariantId;
        Guid padVariantId;
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            m1VariantId = (await db.ProductVariants.FirstAsync(v => v.Sku == "GVN-M1P-CAR")).Id;
            padVariantId = (await db.ProductVariants.FirstAsync(v => v.Sku == "GVN-PADOBS-BLK")).Id;
        }

        // Empty cart initially
        var initialCart = await guestClient.GetFromJsonAsync<CartDto>("/api/cart", JsonOptions);
        Assert.NotNull(initialCart);
        Assert.Empty(initialCart.Items);
        Assert.Equal(0, initialCart.Subtotal);

        // Add M1 Pro x2
        var addResp = await guestClient.PostAsJsonAsync("/api/cart/items", new AddCartItemRequest
        {
            VariantId = m1VariantId,
            Quantity = 2
        });
        Assert.Equal(HttpStatusCode.OK, addResp.StatusCode);
        var cart = await addResp.Content.ReadFromJsonAsync<CartDto>(JsonOptions);
        Assert.NotNull(cart);
        var m1Item = Assert.Single(cart.Items);
        Assert.Equal(2, cart.TotalQuantity);
        Assert.Equal(1_345_000L, cart.Subtotal);

        // Update M1 Pro qty -> 3
        var updateResp = await guestClient.PatchAsJsonAsync($"/api/cart/items/{m1Item.Id}", new UpdateCartItemRequest
        {
            Quantity = 3
        });
        Assert.Equal(HttpStatusCode.OK, updateResp.StatusCode);
        var updatedCart = await updateResp.Content.ReadFromJsonAsync<CartDto>(JsonOptions);
        Assert.NotNull(updatedCart);
        Assert.Equal(3, updatedCart.TotalQuantity);
        Assert.Equal(2_017_500L, updatedCart.Subtotal);

        // Exceeding stock -> 409 Conflict
        var overStockResp = await guestClient.PatchAsJsonAsync($"/api/cart/items/{m1Item.Id}", new UpdateCartItemRequest
        {
            Quantity = 999
        });
        Assert.Equal(HttpStatusCode.Conflict, overStockResp.StatusCode);

        // Add second item and delete it
        var addPadResp = await guestClient.PostAsJsonAsync("/api/cart/items", new AddCartItemRequest
        {
            VariantId = padVariantId,
            Quantity = 1
        });
        Assert.Equal(HttpStatusCode.OK, addPadResp.StatusCode);
        var cartWithPad = await addPadResp.Content.ReadFromJsonAsync<CartDto>(JsonOptions);
        var padItemId = cartWithPad!.Items.Single(i => i.VariantId == padVariantId).Id;

        var deleteResp = await guestClient.DeleteAsync($"/api/cart/items/{padItemId}");
        Assert.Equal(HttpStatusCode.NoContent, deleteResp.StatusCode);

        // Register user & merge guest cart on login
        using var userClient = factory.CreateClient();
        var regResp = await userClient.PostAsJsonAsync("/api/auth/register", new RegisterRequest
        {
            Email = "cartuser@gearvn.vn",
            Password = "Password123!",
            FullName = "Cart User"
        });
        Assert.Equal(HttpStatusCode.Created, regResp.StatusCode);
        var auth = await regResp.Content.ReadFromJsonAsync<AuthResponse>(JsonOptions);
        userClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", auth!.AccessToken);
        userClient.DefaultRequestHeaders.Add("X-Cart-Session", sessionId);

        var mergeResp = await userClient.PostAsJsonAsync("/api/cart/merge", new MergeCartRequest { SessionToken = sessionId });
        Assert.Equal(HttpStatusCode.OK, mergeResp.StatusCode);
        var mergedCart = await mergeResp.Content.ReadFromJsonAsync<CartDto>(JsonOptions);
        Assert.NotNull(mergedCart);
        var mergedItem = Assert.Single(mergedCart.Items);
        Assert.Equal(m1VariantId, mergedItem.VariantId);
        Assert.Equal(3, mergedItem.Quantity);
        Assert.Equal(2_017_500L, mergedCart.Subtotal);

        // Guest session cart should now be empty/deleted
        var guestAfterMerge = await guestClient.GetFromJsonAsync<CartDto>("/api/cart", JsonOptions);
        Assert.NotNull(guestAfterMerge);
        Assert.Empty(guestAfterMerge.Items);
    }

    [Fact]
    public async Task Voucher_ValidateGearvn10CapAndRejectionRules_WorksCorrectly()
    {
        using var factory = await CreateSeededFactoryAsync();
        using var client = factory.CreateClient();

        // Standard 10% on 4,000,000 -> 400,000
        var validResp = await client.PostAsJsonAsync("/api/vouchers/validate", new ValidateVoucherRequest
        {
            Code = "gearvn10",
            Subtotal = 4_000_000L
        });
        Assert.Equal(HttpStatusCode.OK, validResp.StatusCode);
        var validDto = await validResp.Content.ReadFromJsonAsync<VoucherValidationDto>(JsonOptions);
        Assert.NotNull(validDto);
        Assert.True(validDto.IsValid);
        Assert.Equal("GEARVN10", validDto.Code);
        Assert.Equal(400_000L, validDto.DiscountAmount);

        // Capped at MaxDiscount 1,500,000 on 21,900,000
        var cappedResp = await client.PostAsJsonAsync("/api/vouchers/validate", new ValidateVoucherRequest
        {
            Code = "GEARVN10",
            Subtotal = 21_900_000L
        });
        var cappedDto = await cappedResp.Content.ReadFromJsonAsync<VoucherValidationDto>(JsonOptions);
        Assert.True(cappedDto!.IsValid);
        Assert.Equal(1_500_000L, cappedDto.DiscountAmount);

        // Below MinOrderValue (500,000) -> invalid
        var tooSmallResp = await client.PostAsJsonAsync("/api/vouchers/validate", new ValidateVoucherRequest
        {
            Code = "GEARVN10",
            Subtotal = 300_000L
        });
        var tooSmallDto = await tooSmallResp.Content.ReadFromJsonAsync<VoucherValidationDto>(JsonOptions);
        Assert.False(tooSmallDto!.IsValid);
        Assert.Equal(0L, tooSmallDto.DiscountAmount);

        // Non-existent code -> invalid
        var missingResp = await client.PostAsJsonAsync("/api/vouchers/validate", new ValidateVoucherRequest
        {
            Code = "INVALID999",
            Subtotal = 5_000_000L
        });
        var missingDto = await missingResp.Content.ReadFromJsonAsync<VoucherValidationDto>(JsonOptions);
        Assert.False(missingDto!.IsValid);
        Assert.Equal(0L, missingDto.DiscountAmount);
    }

    [Fact]
    public async Task Voucher_K75CustomBuildQuantityChangeAndViVnFormatting_MatchesCheckoutCodAndSepay()
    {
        using var factory = await CreateSeededFactoryAsync();
        using var client = factory.CreateClient();

        // 1. K-75 custom build qty 1: 2.612.500 ₫ -> 10% = 261.250 ₫, total = 2.351.250 ₫
        var qty1Resp = await client.PostAsJsonAsync("/api/vouchers/validate", new ValidateVoucherRequest
        {
            Code = "GEARVN10",
            Subtotal = 2_612_500L
        });
        Assert.Equal(HttpStatusCode.OK, qty1Resp.StatusCode);
        var qty1Dto = await qty1Resp.Content.ReadFromJsonAsync<VoucherValidationDto>(JsonOptions);
        Assert.NotNull(qty1Dto);
        Assert.True(qty1Dto.IsValid);
        Assert.Equal(261_250L, qty1Dto.DiscountAmount);
        Assert.Equal(2_351_250L, 2_612_500L - qty1Dto.DiscountAmount);
        Assert.Contains("261.250 ₫", qty1Dto.Message);
        Assert.DoesNotContain("261,250", qty1Dto.Message);

        // 2. K-75 custom build qty 2: 5.225.000 ₫ -> 10% = 522.500 ₫, total = 4.702.500 ₫
        var qty2Resp = await client.PostAsJsonAsync("/api/vouchers/validate", new ValidateVoucherRequest
        {
            Code = "GEARVN10",
            Subtotal = 5_225_000L
        });
        var qty2Dto = await qty2Resp.Content.ReadFromJsonAsync<VoucherValidationDto>(JsonOptions);
        Assert.NotNull(qty2Dto);
        Assert.True(qty2Dto.IsValid);
        Assert.Equal(522_500L, qty2Dto.DiscountAmount);
        Assert.Equal(4_702_500L, 5_225_000L - qty2Dto.DiscountAmount);
        Assert.Contains("522.500 ₫", qty2Dto.Message);

        // 3. Below MinOrderValue (500.000 ₫) -> 0 ₫ and vi-VN formatted threshold message
        var underMinResp = await client.PostAsJsonAsync("/api/vouchers/validate", new ValidateVoucherRequest
        {
            Code = "GEARVN10",
            Subtotal = 450_000L
        });
        var underMinDto = await underMinResp.Content.ReadFromJsonAsync<VoucherValidationDto>(JsonOptions);
        Assert.NotNull(underMinDto);
        Assert.False(underMinDto.IsValid);
        Assert.Equal(0L, underMinDto.DiscountAmount);
        Assert.Contains("500.000 ₫", underMinDto.Message);
        Assert.DoesNotContain("500,000", underMinDto.Message);

        // 4. MaxDiscount cap respected on large cart (20.000.000 ₫ -> capped at 1.500.000 ₫)
        var maxCapResp = await client.PostAsJsonAsync("/api/vouchers/validate", new ValidateVoucherRequest
        {
            Code = "GEARVN10",
            Subtotal = 20_000_000L
        });
        var maxCapDto = await maxCapResp.Content.ReadFromJsonAsync<VoucherValidationDto>(JsonOptions);
        Assert.NotNull(maxCapDto);
        Assert.True(maxCapDto.IsValid);
        Assert.Equal(1_500_000L, maxCapDto.DiscountAmount);
        Assert.Contains("1.500.000 ₫", maxCapDto.Message);

        // 5. Parity check: COD order total == SePay VietQR order & QR amount == 4.702.500 ₫ (qty 2)
        Guid savedConfigId;
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var k75Product = await db.Products.FirstAsync(p => p.Slug == "gearvn-k75-pro");
            var savedConfig = new SavedConfiguration
            {
                ShareCode = "GVNK75VOUCH2",
                ProductId = k75Product.Id,
                SelectedComponentsJson = """{"case":"case-ewhite","plate":"plate-fr4","switch":"sw-cream","keycap_alpha":"kc-a-graphite","keycap_mod":"kc-m-obsidian","keycap_accent":"kc-ac-vermilion"}""",
                ComputedPrice = 2_612_500L
            };
            db.SavedConfigurations.Add(savedConfig);
            await db.SaveChangesAsync();
            savedConfigId = savedConfig.Id;
        }

        var codResp = await client.PostAsJsonAsync("/api/orders", new CreateOrderRequest
        {
            ShippingAddress = SampleAddress(),
            GuestEmail = "voucher.cod@gearvn.vn",
            PaymentMethod = "COD",
            VoucherCode = "GEARVN10",
            Items = [new CreateOrderItemRequest { SavedConfigId = savedConfigId, Quantity = 2 }]
        });
        Assert.Equal(HttpStatusCode.Created, codResp.StatusCode);
        var codOrder = await codResp.Content.ReadFromJsonAsync<OrderDto>(JsonOptions);
        Assert.NotNull(codOrder);
        Assert.Equal(5_225_000L, codOrder.Subtotal);
        Assert.Equal(522_500L, codOrder.DiscountAmount);
        Assert.Equal(0L, codOrder.ShippingFee);
        Assert.Equal(4_702_500L, codOrder.TotalAmount);

        var sepayResp = await client.PostAsJsonAsync("/api/orders", new CreateOrderRequest
        {
            ShippingAddress = SampleAddress(),
            GuestEmail = "voucher.sepay@gearvn.vn",
            PaymentMethod = "SEPAY_VIETQR",
            VoucherCode = "GEARVN10",
            Items = [new CreateOrderItemRequest { SavedConfigId = savedConfigId, Quantity = 2 }]
        });
        Assert.Equal(HttpStatusCode.Created, sepayResp.StatusCode);
        var sepayOrder = await sepayResp.Content.ReadFromJsonAsync<OrderDto>(JsonOptions);
        Assert.NotNull(sepayOrder);
        Assert.Equal(codOrder.TotalAmount, sepayOrder.TotalAmount);
        Assert.NotNull(sepayOrder.SepayQr);
        Assert.Equal(4_702_500L, sepayOrder.SepayQr.Amount);
        Assert.Contains("amount=4702500", sepayOrder.SepayQr.QrImageUrl);
    }

    [Fact]
    public async Task Orders_CodAndSepayVietQrWithCustomBuild_DeductsStockClearsCartAndReturnsQr()
    {
        using var factory = await CreateSeededFactoryAsync();
        using var userClient = factory.CreateClient();
        using var otherUserClient = factory.CreateClient();
        using var guestClient = factory.CreateClient();

        Guid k75VariantId;
        Guid padVariantId;
        Guid savedConfigId;
        int initialK75Stock;

        var regUser = await (await userClient.PostAsJsonAsync("/api/auth/register", new RegisterRequest
        {
            Email = "buyer1@gearvn.vn",
            Password = "Password123!",
            FullName = "Buyer One"
        })).Content.ReadFromJsonAsync<AuthResponse>(JsonOptions);
        var regOther = await (await otherUserClient.PostAsJsonAsync("/api/auth/register", new RegisterRequest
        {
            Email = "otherbuyer@gearvn.vn",
            Password = "Password123!",
            FullName = "Other Buyer"
        })).Content.ReadFromJsonAsync<AuthResponse>(JsonOptions);

        userClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", regUser!.AccessToken);
        otherUserClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", regOther!.AccessToken);

        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var k75Variant = await db.ProductVariants.FirstAsync(v => v.Sku == "GVN-K75-OBS");
            var padVariant = await db.ProductVariants.FirstAsync(v => v.Sku == "GVN-PADOBS-BLK");
            var k75Product = await db.Products.FirstAsync(p => p.Slug == "gearvn-k75-pro");

            k75VariantId = k75Variant.Id;
            initialK75Stock = k75Variant.StockQty;
            padVariantId = padVariant.Id;

            var savedConfig = new SavedConfiguration
            {
                ShareCode = "GVNCUSTOM75",
                UserId = regUser.User.Id,
                ProductId = k75Product.Id,
                SelectedComponentsJson = """{"caseFinish":"case-obsidian","plate":"plate-pc","switchType":"sw-oilking"}""",
                ComputedPrice = 5_090_000L
            };
            db.SavedConfigurations.Add(savedConfig);
            await db.SaveChangesAsync();
            savedConfigId = savedConfig.Id;
        }

        // User adds K75 variant + CUSTOM_3D build to cart, then checks out with COD + GEARVN10
        await userClient.PostAsJsonAsync("/api/cart/items", new AddCartItemRequest
        {
            VariantId = k75VariantId,
            Quantity = 1
        });
        await userClient.PostAsJsonAsync("/api/cart/items", new AddCartItemRequest
        {
            SavedConfigId = savedConfigId,
            Quantity = 1
        });

        var codOrderResp = await userClient.PostAsJsonAsync("/api/orders", new CreateOrderRequest
        {
            ShippingAddress = SampleAddress(),
            PaymentMethod = "COD",
            VoucherCode = "GEARVN10",
            Note = "Giao gio hanh chinh"
        });
        Assert.Equal(HttpStatusCode.Created, codOrderResp.StatusCode);
        var codOrder = await codOrderResp.Content.ReadFromJsonAsync<OrderDto>(JsonOptions);
        Assert.NotNull(codOrder);
        Assert.StartsWith("GVN", codOrder.OrderCode);
        Assert.DoesNotContain("-", codOrder.OrderCode);
        Assert.Equal(6_162_500L, codOrder.Subtotal); // 1,072,500 + 5,090,000
        Assert.Equal(616_250L, codOrder.DiscountAmount); // 10%
        Assert.Equal(0L, codOrder.ShippingFee);
        Assert.Equal(5_546_250L, codOrder.TotalAmount);
        Assert.Equal("COD", codOrder.PaymentMethod);
        Assert.Equal("UNPAID", codOrder.PaymentStatus);
        Assert.Equal("PENDING", codOrder.OrderStatus);
        Assert.Null(codOrder.SepayQr);
        Assert.Equal(2, codOrder.Items.Count);
        Assert.Contains(codOrder.Items, i => i.ItemType == "CUSTOM_3D" && i.UnitPriceSnapshot == 5_090_000L);

        // Cart cleared & stock decremented
        var cartAfter = await userClient.GetFromJsonAsync<CartDto>("/api/cart", JsonOptions);
        Assert.Empty(cartAfter!.Items);

        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var k75Variant = await db.ProductVariants.FirstAsync(v => v.Id == k75VariantId);
            Assert.Equal(initialK75Stock - 1, k75Variant.StockQty);
        }

        // /api/orders/my returns user order; other user gets 403
        var myOrders = await userClient.GetFromJsonAsync<List<OrderDto>>("/api/orders/my", JsonOptions);
        Assert.Contains(myOrders!, o => o.OrderCode == codOrder.OrderCode);

        var forbiddenOrderGet = await otherUserClient.GetAsync($"/api/orders/{codOrder.OrderCode}");
        Assert.Equal(HttpStatusCode.Forbidden, forbiddenOrderGet.StatusCode);

        // Guest adds 1 mousepad (69,000 -> 30,000 shipping fee) and checks out with SEPAY_VIETQR
        guestClient.DefaultRequestHeaders.Add("X-Cart-Session", "guest-sepay-session");
        await guestClient.PostAsJsonAsync("/api/cart/items", new AddCartItemRequest
        {
            VariantId = padVariantId,
            Quantity = 1
        });

        var sepayOrderResp = await guestClient.PostAsJsonAsync("/api/orders", new CreateOrderRequest
        {
            ShippingAddress = SampleAddress(),
            GuestEmail = "guest.qr@gearvn.vn",
            PaymentMethod = "SEPAY_VIETQR"
        });
        Assert.Equal(HttpStatusCode.Created, sepayOrderResp.StatusCode);
        var sepayOrder = await sepayOrderResp.Content.ReadFromJsonAsync<OrderDto>(JsonOptions);
        Assert.NotNull(sepayOrder);
        Assert.Equal(69_000L, sepayOrder.Subtotal);
        Assert.Equal(30_000L, sepayOrder.ShippingFee);
        Assert.Equal(99_000L, sepayOrder.TotalAmount);
        Assert.NotNull(sepayOrder.SepayQr);
        Assert.Contains($"acc={TestAccountNumber}", sepayOrder.SepayQr.QrImageUrl);
        Assert.Contains("amount=99000", sepayOrder.SepayQr.QrImageUrl);
        Assert.Contains($"des={sepayOrder.OrderCode}", sepayOrder.SepayQr.QrImageUrl);

        // Guest order lookup requires tracking token (POST /tracking-token avoids email in URL)
        var tokenReq = await guestClient.PostAsJsonAsync(
            $"/api/orders/{sepayOrder.OrderCode}/tracking-token",
            new IssueTrackingTokenRequest { Email = "guest.qr@gearvn.vn" });
        Assert.Equal(HttpStatusCode.OK, tokenReq.StatusCode);
        var tokenDto = await tokenReq.Content.ReadFromJsonAsync<TrackingTokenResponse>(JsonOptions);
        Assert.NotNull(tokenDto?.TrackingToken);

        using (var okReq = new HttpRequestMessage(HttpMethod.Get, $"/api/orders/{sepayOrder.OrderCode}"))
        {
            okReq.Headers.Add("X-Order-Tracking-Token", tokenDto.TrackingToken);
            var guestOk = await guestClient.SendAsync(okReq);
            Assert.Equal(HttpStatusCode.OK, guestOk.StatusCode);
        }

        // Legacy ?guestEmail= query param MUST NOT grant access
        var legacyDenied = await guestClient.GetAsync($"/api/orders/{sepayOrder.OrderCode}?guestEmail=guest.qr@gearvn.vn");
        Assert.Equal(HttpStatusCode.Forbidden, legacyDenied.StatusCode);

        var wrongEmailToken = await guestClient.PostAsJsonAsync(
            $"/api/orders/{sepayOrder.OrderCode}/tracking-token",
            new IssueTrackingTokenRequest { Email = "wrong@gearvn.vn" });
        Assert.Equal(HttpStatusCode.Forbidden, wrongEmailToken.StatusCode);
    }

    [Fact]
    public async Task Orders_ConcurrentOrderForLastStockUnit_AllowsOnlyOneAndReturns409ForSecond()
    {
        using var factory = await CreateSeededFactoryAsync();
        Guid scarceVariantId;

        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var variant = await db.ProductVariants.FirstAsync(v => v.Sku == "GVN-ARC01-RAW");
            variant.StockQty = 1;
            await db.SaveChangesAsync();
            scarceVariantId = variant.Id;
        }

        using var client1 = factory.CreateClient();
        using var client2 = factory.CreateClient();

        var req1 = new CreateOrderRequest
        {
            ShippingAddress = SampleAddress(),
            GuestEmail = "race1@gearvn.vn",
            PaymentMethod = "COD",
            Items = [new CreateOrderItemRequest { VariantId = scarceVariantId, Quantity = 1 }]
        };
        var req2 = new CreateOrderRequest
        {
            ShippingAddress = SampleAddress(),
            GuestEmail = "race2@gearvn.vn",
            PaymentMethod = "COD",
            Items = [new CreateOrderItemRequest { VariantId = scarceVariantId, Quantity = 1 }]
        };

        var responses = await Task.WhenAll(
            client1.PostAsJsonAsync("/api/orders", req1),
            client2.PostAsJsonAsync("/api/orders", req2));

        var statuses = responses.Select(r => r.StatusCode).OrderBy(s => (int)s).ToArray();
        Assert.Equal([HttpStatusCode.Created, HttpStatusCode.Conflict], statuses);

        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var variant = await db.ProductVariants.FirstAsync(v => v.Id == scarceVariantId);
            Assert.Equal(0, variant.StockQty);
        }
    }

    [Fact]
    public async Task SepayWebhook_ValidatesApiKeyAmountMatchingIdempotencyAndUpdatesPaymentStatus()
    {
        using var factory = await CreateSeededFactoryAsync();
        using var client = factory.CreateClient();

        Guid padVariantId;
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            padVariantId = (await db.ProductVariants.FirstAsync(v => v.Sku == "GVN-PADOBS-BLK")).Id;
        }

        var orderResp = await client.PostAsJsonAsync("/api/orders", new CreateOrderRequest
        {
            ShippingAddress = SampleAddress(),
            GuestEmail = "sepay.buyer@gearvn.vn",
            PaymentMethod = "SEPAY_VIETQR",
            Items = [new CreateOrderItemRequest { VariantId = padVariantId, Quantity = 1 }]
        });
        var order = await orderResp.Content.ReadFromJsonAsync<OrderDto>(JsonOptions);
        Assert.NotNull(order);
        Assert.Equal(99_000L, order.TotalAmount);

        // 1. Wrong/missing Apikey -> 401
        var unauthWebhook = await client.PostAsJsonAsync("/api/payments/sepay-webhook", new
        {
            id = 1001,
            transferType = "in",
            transferAmount = 99_000,
            content = $"Thanh toan {order.OrderCode}"
        });
        Assert.Equal(HttpStatusCode.Unauthorized, unauthWebhook.StatusCode);

        client.DefaultRequestHeaders.TryAddWithoutValidation("Authorization", $"Apikey {TestWebhookApiKey}");

        // 2. Underpayment -> stays UNPAID
        var underpayResp = await client.PostAsJsonAsync("/api/payments/sepay-webhook", new
        {
            id = 1002,
            gateway = "MBBank",
            transferType = "in",
            transferAmount = 50_000,
            content = $"CK {order.OrderCode}"
        });
        Assert.Equal(HttpStatusCode.OK, underpayResp.StatusCode);
        var underpayResult = await underpayResp.Content.ReadFromJsonAsync<SepayWebhookResultDto>(JsonOptions);
        Assert.Equal("amount_mismatch", underpayResult!.Status);

        var statusAfterUnderpay = await GetPaymentStatusWithTokenAsync(client, order.OrderCode, order.TrackingToken!);
        Assert.Equal("UNPAID", statusAfterUnderpay!.PaymentStatus);
        Assert.Equal("PENDING", statusAfterUnderpay.OrderStatus);

        // 3. Valid full transfer -> PAID & CONFIRMED
        var paidPayload = new
        {
            id = 987654321,
            gateway = "MBBank",
            transactionDate = "2026-12-03 17:45:00",
            accountNumber = TestAccountNumber,
            content = $"MBVCB {order.OrderCode} GEARVN",
            transferType = "in",
            transferAmount = 99_000,
            referenceCode = "FT263370001"
        };
        var paidResp = await client.PostAsJsonAsync("/api/payments/sepay-webhook", paidPayload);
        Assert.Equal(HttpStatusCode.OK, paidResp.StatusCode);
        var paidResult = await paidResp.Content.ReadFromJsonAsync<SepayWebhookResultDto>(JsonOptions);
        Assert.True(paidResult!.Success);
        Assert.False(paidResult.AlreadyProcessed);
        Assert.Equal("processed", paidResult.Status);
        Assert.Equal(order.OrderCode, paidResult.OrderCode);

        var statusAfterPaid = await GetPaymentStatusWithTokenAsync(client, order.OrderCode, order.TrackingToken!);
        Assert.Equal("PAID", statusAfterPaid!.PaymentStatus);
        Assert.Equal("CONFIRMED", statusAfterPaid.OrderStatus);
        Assert.NotNull(statusAfterPaid.PaidAt);

        // 4. Duplicate replay with same SePay id -> idempotent, only 1 PaymentTransaction
        var replayResp = await client.PostAsJsonAsync("/api/payments/sepay-webhook", paidPayload);
        Assert.Equal(HttpStatusCode.OK, replayResp.StatusCode);
        var replayResult = await replayResp.Content.ReadFromJsonAsync<SepayWebhookResultDto>(JsonOptions);
        Assert.True(replayResult!.Success);
        Assert.True(replayResult.AlreadyProcessed);
        Assert.Equal("already_processed", replayResult.Status);

        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var txCount = await db.PaymentTransactions.CountAsync(t => t.ExternalTxId == "987654321");
            Assert.Equal(1, txCount);
        }
    }

    [Fact]
    public async Task SepaySandbox_SimulateSuccessRunsFullWebhookPipelineAndBlocks403WhenLive()
    {
        // Part A: Live mode (SandboxMode = false) -> QR is live, simulate endpoint MUST return 403 Forbidden
        using (var liveFactory = await CreateSeededFactoryAsync(sandboxMode: false))
        using (var liveClient = liveFactory.CreateClient())
        {
            Guid livePadVariantId;
            using (var scope = liveFactory.Services.CreateScope())
            {
                var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
                livePadVariantId = (await db.ProductVariants.FirstAsync(v => v.Sku == "GVN-PADOBS-BLK")).Id;
            }

            var liveOrderResp = await liveClient.PostAsJsonAsync("/api/orders", new CreateOrderRequest
            {
                ShippingAddress = SampleAddress(),
                GuestEmail = "live.sepay@gearvn.vn",
                PaymentMethod = "SEPAY_VIETQR",
                Items = [new CreateOrderItemRequest { VariantId = livePadVariantId, Quantity = 1 }]
            });
            Assert.Equal(HttpStatusCode.Created, liveOrderResp.StatusCode);
            var liveOrder = await liveOrderResp.Content.ReadFromJsonAsync<OrderDto>(JsonOptions);
            Assert.NotNull(liveOrder?.SepayQr);
            Assert.False(liveOrder.SepayQr.IsSandbox);
            Assert.Equal(TestAccountNumber, liveOrder.SepayQr.AccountNumber);

            var forbiddenSim = await liveClient.PostAsJsonAsync(
                "/api/payments/sandbox/simulate-success",
                new SimulateSandboxPaymentRequest { OrderCode = liveOrder.OrderCode });
            Assert.Equal(HttpStatusCode.Forbidden, forbiddenSim.StatusCode);

            var liveStatusAfter = await GetPaymentStatusWithTokenAsync(liveClient, liveOrder.OrderCode, liveOrder.TrackingToken!);
            Assert.Equal("UNPAID", liveStatusAfter!.PaymentStatus);
            Assert.Equal("PENDING", liveStatusAfter.OrderStatus);
        }

        // Part B: Sandbox mode (SandboxMode = true) -> virtual STK 0000000001 + full webhook pipeline + idempotency
        using var sandboxFactory = await CreateSeededFactoryAsync(sandboxMode: true);
        using var sandboxClient = sandboxFactory.CreateClient();

        Guid sandboxPadVariantId;
        using (var scope = sandboxFactory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            sandboxPadVariantId = (await db.ProductVariants.FirstAsync(v => v.Sku == "GVN-PADOBS-BLK")).Id;
        }

        var orderResp = await sandboxClient.PostAsJsonAsync("/api/orders", new CreateOrderRequest
        {
            ShippingAddress = SampleAddress(),
            GuestEmail = "sandbox.buyer@gearvn.vn",
            PaymentMethod = "SEPAY_VIETQR",
            Items = [new CreateOrderItemRequest { VariantId = sandboxPadVariantId, Quantity = 1 }]
        });
        Assert.Equal(HttpStatusCode.Created, orderResp.StatusCode);
        var order = await orderResp.Content.ReadFromJsonAsync<OrderDto>(JsonOptions);
        Assert.NotNull(order?.SepayQr);
        Assert.True(order.SepayQr.IsSandbox);
        Assert.Equal("MB", order.SepayQr.BankCode);
        Assert.Equal(TestSandboxAccountNumber, order.SepayQr.AccountNumber);
        Assert.Contains($"acc={TestSandboxAccountNumber}&bank=MB", order.SepayQr.QrImageUrl);

        // Live API key must be rejected when SandboxMode = true
        using (var wrongKeyReq = new HttpRequestMessage(HttpMethod.Post, "/api/payments/sepay-webhook")
        {
            Content = JsonContent.Create(new
            {
                id = 777001,
                transferType = "in",
                transferAmount = order.TotalAmount,
                content = $"LIVE KEY {order.OrderCode}"
            })
        })
        {
            wrongKeyReq.Headers.TryAddWithoutValidation("Authorization", $"Apikey {TestWebhookApiKey}");
            var wrongKeyResp = await sandboxClient.SendAsync(wrongKeyReq);
            Assert.Equal(HttpStatusCode.Unauthorized, wrongKeyResp.StatusCode);
        }

        // Simulate payment success -> runs ProcessWebhookAsync with Sandbox key
        var simResp = await sandboxClient.PostAsJsonAsync(
            "/api/payments/sandbox/simulate-success",
            new SimulateSandboxPaymentRequest { OrderCode = order.OrderCode });
        Assert.Equal(HttpStatusCode.OK, simResp.StatusCode);
        var simResult = await simResp.Content.ReadFromJsonAsync<SepayWebhookResultDto>(JsonOptions);
        Assert.NotNull(simResult);
        Assert.True(simResult.Success);
        Assert.True(simResult.IsSandbox);
        Assert.False(simResult.AlreadyProcessed);
        Assert.Equal("processed", simResult.Status);
        Assert.Equal(order.OrderCode, simResult.OrderCode);
        Assert.False(string.IsNullOrWhiteSpace(simResult.ExternalTxId));
        Assert.Equal($"SBX-{order.OrderCode}", simResult.ReferenceCode);

        var statusAfterSim = await GetPaymentStatusWithTokenAsync(sandboxClient, order.OrderCode, order.TrackingToken!);
        Assert.Equal("PAID", statusAfterSim!.PaymentStatus);
        Assert.Equal("CONFIRMED", statusAfterSim.OrderStatus);
        Assert.NotNull(statusAfterSim.PaidAt);

        // Second simulate call -> idempotent (already_processed, still 1 PaymentTransaction)
        var replaySim = await sandboxClient.PostAsJsonAsync(
            "/api/payments/sandbox/simulate-success",
            new SimulateSandboxPaymentRequest { OrderCode = order.OrderCode });
        Assert.Equal(HttpStatusCode.OK, replaySim.StatusCode);
        var replayResult = await replaySim.Content.ReadFromJsonAsync<SepayWebhookResultDto>(JsonOptions);
        Assert.True(replayResult!.Success);
        Assert.True(replayResult.AlreadyProcessed);
        Assert.Equal("already_processed", replayResult.Status);

        using (var scope = sandboxFactory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var txs = await db.PaymentTransactions
                .Where(t => t.OrderId == order.Id)
                .ToListAsync();
            var tx = Assert.Single(txs);
            Assert.Equal("SEPAY_SANDBOX", tx.Gateway);
            Assert.Equal(simResult.ExternalTxId, tx.ExternalTxId);

            var confirmHistory = await db.OrderStatusHistories
                .FirstOrDefaultAsync(h => h.OrderId == order.Id && h.ToStatus == "CONFIRMED");
            Assert.NotNull(confirmHistory);
            Assert.Contains("[SANDBOX]", confirmHistory.Note ?? string.Empty);
        }

        // COD order cannot be simulated -> 400 BadRequest; unknown order -> 404 NotFound
        var codOrderResp = await sandboxClient.PostAsJsonAsync("/api/orders", new CreateOrderRequest
        {
            ShippingAddress = SampleAddress(),
            GuestEmail = "sandbox.cod@gearvn.vn",
            PaymentMethod = "COD",
            Items = [new CreateOrderItemRequest { VariantId = sandboxPadVariantId, Quantity = 1 }]
        });
        var codOrder = await codOrderResp.Content.ReadFromJsonAsync<OrderDto>(JsonOptions);
        var codSim = await sandboxClient.PostAsJsonAsync(
            "/api/payments/sandbox/simulate-success",
            new SimulateSandboxPaymentRequest { OrderCode = codOrder!.OrderCode });
        Assert.Equal(HttpStatusCode.BadRequest, codSim.StatusCode);

        var missingSim = await sandboxClient.PostAsJsonAsync(
            "/api/payments/sandbox/simulate-success",
            new SimulateSandboxPaymentRequest { OrderCode = "GVN00000000XXXX" });
        Assert.Equal(HttpStatusCode.NotFound, missingSim.StatusCode);
    }

    [Fact]
    public async Task AddressValidation_RejectsCrossProvinceHierarchyAndInvalidPhoneOnOrdersAndUserAddresses()
    {
        using var factory = await CreateSeededFactoryAsync();
        using var client = factory.CreateClient();

        Guid padVariantId;
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            padVariantId = (await db.ProductVariants.FirstAsync(v => v.Sku == "GVN-PADOBS-BLK")).Id;
        }

        // 1. Order API must reject TP.HCM + Quan Hoan Kiem + Phuong Hang Bai (BUG 01)
        var mismatchOrder = await client.PostAsJsonAsync("/api/orders", new CreateOrderRequest
        {
            ShippingAddress = new ShippingAddressDto
            {
                ReceiverName = "Nguyen Van A",
                Phone = "0901234567",
                ProvinceCity = "TP. Hồ Chí Minh",
                District = "Quận Hoàn Kiếm",
                Ward = "Phường Hàng Bài",
                StreetDetail = "12 Le Loi"
            },
            GuestEmail = "addr.mismatch@gearvn.vn",
            PaymentMethod = "COD",
            Items = [new CreateOrderItemRequest { VariantId = padVariantId, Quantity = 1 }]
        });
        Assert.Equal(HttpStatusCode.BadRequest, mismatchOrder.StatusCode);
        var orderErr = await mismatchOrder.Content.ReadAsStringAsync();
        Assert.Contains("INVALID_SHIPPING_ADDRESS", orderErr);

        // 2. Register user and verify Auth Addresses endpoint also rejects mismatched hierarchy & bad phone
        var regResp = await client.PostAsJsonAsync("/api/auth/register", new RegisterRequest
        {
            Email = "addrtest@gearvn.vn",
            Password = "Password123!",
            FullName = "Address User"
        });
        var auth = await regResp.Content.ReadFromJsonAsync<AuthResponse>(JsonOptions);
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", auth!.AccessToken);

        var badAddrResp = await client.PostAsJsonAsync("/api/auth/addresses", new CreateAddressRequest
        {
            ReceiverName = "Address User",
            Phone = "123",
            ProvinceCity = "TP. Hồ Chí Minh",
            District = "Quận Hoàn Kiếm",
            Ward = "Phường Hàng Bài",
            StreetDetail = "10 Pho Hue",
            IsDefault = true
        });
        Assert.Equal(HttpStatusCode.BadRequest, badAddrResp.StatusCode);
        var addrErr = await badAddrResp.Content.ReadAsStringAsync();
        Assert.Contains("INVALID_SHIPPING_ADDRESS", addrErr);

        // 3. Valid Hanoi address succeeds & canonicalizes names, and PUT rejects mismatch
        var goodAddrResp = await client.PostAsJsonAsync("/api/auth/addresses", new CreateAddressRequest
        {
            ReceiverName = "  Nguyen   Minh  ",
            Phone = "0901 234 567",
            ProvinceCity = "HN",
            District = "Hoan Kiem",
            Ward = "Hang Bai",
            StreetDetail = "  15 Hang Bai  ",
            IsDefault = true
        });
        Assert.Equal(HttpStatusCode.Created, goodAddrResp.StatusCode);
        var saved = await goodAddrResp.Content.ReadFromJsonAsync<AddressDto>(JsonOptions);
        Assert.Equal("Hà Nội", saved!.ProvinceCity);
        Assert.Equal("Quận Hoàn Kiếm", saved.District);
        Assert.Equal("Phường Hàng Bài", saved.Ward);

        var badUpdate = await client.PutAsJsonAsync($"/api/auth/addresses/{saved.Id}", new UpdateAddressRequest
        {
            ReceiverName = "Nguyen Minh",
            Phone = "0901234567",
            ProvinceCity = "TP. Hồ Chí Minh",
            District = "Quận Hoàn Kiếm",
            Ward = "Phường Hàng Bài",
            StreetDetail = "15 Hang Bai",
            IsDefault = true
        });
        Assert.Equal(HttpStatusCode.BadRequest, badUpdate.StatusCode);
    }

    [Fact]
    public async Task Orders_IdempotencyKey_PreventsDuplicatesAndDetectsPayloadConflicts()
    {
        using var factory = await CreateSeededFactoryAsync();
        using var client = factory.CreateClient();

        Guid variantId;
        int initialStock;
        int initialVoucherUsed;
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var v = await db.ProductVariants.FirstAsync(x => x.Sku == "GVN-K75-OBS");
            variantId = v.Id;
            initialStock = v.StockQty;
            initialVoucherUsed = (await db.Vouchers.FirstAsync(x => x.Code == "GEARVN10")).UsedCount;
        }

        // 1. Direct items replay with same Idempotency-Key returns same order, deducts stock/voucher ONCE
        const string directKey = "idem-direct-key-001";
        var directReq = new CreateOrderRequest
        {
            ShippingAddress = SampleAddress(),
            GuestEmail = "idem.direct@gearvn.vn",
            PaymentMethod = "COD",
            VoucherCode = "GEARVN10",
            Items = [new CreateOrderItemRequest { VariantId = variantId, Quantity = 1 }]
        };

        using var req1 = new HttpRequestMessage(HttpMethod.Post, "/api/orders") { Content = JsonContent.Create(directReq) };
        req1.Headers.Add("Idempotency-Key", directKey);
        var resp1 = await client.SendAsync(req1);
        Assert.Equal(HttpStatusCode.Created, resp1.StatusCode);
        var order1 = await resp1.Content.ReadFromJsonAsync<OrderDto>(JsonOptions);

        using var req2 = new HttpRequestMessage(HttpMethod.Post, "/api/orders") { Content = JsonContent.Create(directReq) };
        req2.Headers.Add("Idempotency-Key", directKey);
        var resp2 = await client.SendAsync(req2);
        Assert.Equal(HttpStatusCode.OK, resp2.StatusCode);
        var order2 = await resp2.Content.ReadFromJsonAsync<OrderDto>(JsonOptions);

        Assert.Equal(order1!.OrderCode, order2!.OrderCode);

        // Same key with modified payload -> 409 IDEMPOTENCY_CONFLICT
        var modifiedReq = new CreateOrderRequest
        {
            ShippingAddress = SampleAddress(),
            GuestEmail = "idem.direct@gearvn.vn",
            PaymentMethod = "COD",
            Items = [new CreateOrderItemRequest { VariantId = variantId, Quantity = 2 }]
        };
        using var reqConflict = new HttpRequestMessage(HttpMethod.Post, "/api/orders") { Content = JsonContent.Create(modifiedReq) };
        reqConflict.Headers.Add("Idempotency-Key", directKey);
        var respConflict = await client.SendAsync(reqConflict);
        Assert.Equal(HttpStatusCode.Conflict, respConflict.StatusCode);
        Assert.Contains("IDEMPOTENCY_CONFLICT", await respConflict.Content.ReadAsStringAsync());

        // 2. Cart checkout retry AFTER cart cleared returns same OrderCode
        const string cartSess = "idem-cart-sess-01";
        const string cartKey = "idem-cart-key-002";
        using var cartClient = factory.CreateClient();
        cartClient.DefaultRequestHeaders.Add("X-Cart-Session", cartSess);
        await cartClient.PostAsJsonAsync("/api/cart/items", new AddCartItemRequest { VariantId = variantId, Quantity = 1 });

        var cartCheckoutReq = new CreateOrderRequest
        {
            ShippingAddress = SampleAddress(),
            GuestEmail = "idem.cart@gearvn.vn",
            PaymentMethod = "COD",
            SessionToken = cartSess
        };
        using var cReq1 = new HttpRequestMessage(HttpMethod.Post, "/api/orders") { Content = JsonContent.Create(cartCheckoutReq) };
        cReq1.Headers.Add("Idempotency-Key", cartKey);
        var cOrder1 = await (await cartClient.SendAsync(cReq1)).Content.ReadFromJsonAsync<OrderDto>(JsonOptions);

        // Retry with empty cart (already cleared)
        using var cReq2 = new HttpRequestMessage(HttpMethod.Post, "/api/orders") { Content = JsonContent.Create(cartCheckoutReq) };
        cReq2.Headers.Add("Idempotency-Key", cartKey);
        var cResp2 = await cartClient.SendAsync(cReq2);
        Assert.Equal(HttpStatusCode.OK, cResp2.StatusCode);
        var cOrder2 = await cResp2.Content.ReadFromJsonAsync<OrderDto>(JsonOptions);
        Assert.Equal(cOrder1!.OrderCode, cOrder2!.OrderCode);

        // 3. Different key creates a distinct order
        using var req3 = new HttpRequestMessage(HttpMethod.Post, "/api/orders") { Content = JsonContent.Create(directReq) };
        req3.Headers.Add("Idempotency-Key", "idem-direct-key-003");
        var resp3 = await client.SendAsync(req3);
        Assert.Equal(HttpStatusCode.Created, resp3.StatusCode);
        var order3 = await resp3.Content.ReadFromJsonAsync<OrderDto>(JsonOptions);
        Assert.NotEqual(order1.OrderCode, order3!.OrderCode);

        // Stock deducted 3 times total (order1, cOrder1, order3), voucher used 2 times (order1, order3)
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            Assert.Equal(3, await db.Orders.CountAsync());
            var vAfter = await db.ProductVariants.FirstAsync(x => x.Id == variantId);
            Assert.Equal(initialStock - 3, vAfter.StockQty);
            var voucherAfter = await db.Vouchers.FirstAsync(x => x.Code == "GEARVN10");
            Assert.Equal(initialVoucherUsed + 2, voucherAfter.UsedCount);
        }
    }

    [Fact]
    public async Task Orders_TrackingPrivacyAndPaymentStatus_BlocksUnauthorizedAccessAndNoPiiLeak()
    {
        using var factory = await CreateSeededFactoryAsync();
        using var guestClient = factory.CreateClient();
        using var attackerClient = factory.CreateClient();

        Guid padVariantId;
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            padVariantId = (await db.ProductVariants.FirstAsync(v => v.Sku == "GVN-PADOBS-BLK")).Id;
        }

        var guestOrderResp = await guestClient.PostAsJsonAsync("/api/orders", new CreateOrderRequest
        {
            ShippingAddress = SampleAddress(),
            GuestEmail = "privacy.guest@gearvn.vn",
            PaymentMethod = "SEPAY_VIETQR",
            Items = [new CreateOrderItemRequest { VariantId = padVariantId, Quantity = 1 }]
        });
        var guestOrder = await guestOrderResp.Content.ReadFromJsonAsync<OrderDto>(JsonOptions);
        Assert.NotNull(guestOrder?.TrackingToken);

        // Unauthenticated without tracking token -> 403 on BOTH detail and payment-status, zero PII leaked
        var unauthDetail = await attackerClient.GetAsync($"/api/orders/{guestOrder.OrderCode}");
        Assert.Equal(HttpStatusCode.Forbidden, unauthDetail.StatusCode);
        Assert.DoesNotContain("privacy.guest@gearvn.vn", await unauthDetail.Content.ReadAsStringAsync());

        var unauthStatus = await attackerClient.GetAsync($"/api/orders/{guestOrder.OrderCode}/payment-status");
        Assert.Equal(HttpStatusCode.Forbidden, unauthStatus.StatusCode);

        // Tampered token -> 403
        using (var badReq = new HttpRequestMessage(HttpMethod.Get, $"/api/orders/{guestOrder.OrderCode}/payment-status"))
        {
            badReq.Headers.Add("X-Order-Tracking-Token", guestOrder.TrackingToken + "tampered");
            var badResp = await attackerClient.SendAsync(badReq);
            Assert.Equal(HttpStatusCode.Forbidden, badResp.StatusCode);
        }

        // Valid token -> 200 with minimal fields (no email/address/phone)
        using (var okReq = new HttpRequestMessage(HttpMethod.Get, $"/api/orders/{guestOrder.OrderCode}/payment-status"))
        {
            okReq.Headers.Add("X-Order-Tracking-Token", guestOrder.TrackingToken);
            var okResp = await guestClient.SendAsync(okReq);
            Assert.Equal(HttpStatusCode.OK, okResp.StatusCode);
            var body = await okResp.Content.ReadAsStringAsync();
            Assert.DoesNotContain("privacy.guest@gearvn.vn", body);
            Assert.DoesNotContain("0901234567", body);
        }
    }

    [Fact]
    public async Task Orders_LateSepayWebhookOnCancelledOrder_RecordsReconciliationWithoutMarkingPaid()
    {
        using var factory = await CreateSeededFactoryAsync();
        using var client = factory.CreateClient();

        Guid padVariantId;
        int initialStock;
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var v = await db.ProductVariants.FirstAsync(x => x.Sku == "GVN-PADOBS-BLK");
            padVariantId = v.Id;
            initialStock = v.StockQty;
        }

        var orderResp = await client.PostAsJsonAsync("/api/orders", new CreateOrderRequest
        {
            ShippingAddress = SampleAddress(),
            GuestEmail = "latepay@gearvn.vn",
            PaymentMethod = "SEPAY_VIETQR",
            Items = [new CreateOrderItemRequest { VariantId = padVariantId, Quantity = 1 }]
        });
        var order = await orderResp.Content.ReadFromJsonAsync<OrderDto>(JsonOptions);
        Assert.NotNull(order);

        // Login as Admin and cancel order -> restores stock once
        var adminLogin = await (await client.PostAsJsonAsync("/api/auth/login", new LoginRequest
        {
            Email = "admin@gearvn.vn",
            Password = "Admin@123!"
        })).Content.ReadFromJsonAsync<AuthResponse>(JsonOptions);
        using var adminClient = factory.CreateClient();
        adminClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", adminLogin!.AccessToken);

        var cancelResp = await adminClient.PatchAsJsonAsync(
            $"/api/admin/orders/{order.Id}/status",
            new { toStatus = "CANCELLED", note = "Khach doi y" });
        Assert.Equal(HttpStatusCode.OK, cancelResp.StatusCode);

        // Calling CANCELLED again must fail 400 and NOT double-restore stock
        var cancelAgain = await adminClient.PatchAsJsonAsync(
            $"/api/admin/orders/{order.Id}/status",
            new { toStatus = "CANCELLED", note = "Huy lan 2" });
        Assert.Equal(HttpStatusCode.BadRequest, cancelAgain.StatusCode);

        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var vAfter = await db.ProductVariants.FirstAsync(x => x.Id == padVariantId);
            Assert.Equal(initialStock, vAfter.StockQty);
        }

        // Late SePay webhook arrives -> recorded for reconciliation, order remains CANCELLED / UNPAID
        using var whReq = new HttpRequestMessage(HttpMethod.Post, "/api/payments/sepay-webhook")
        {
            Content = JsonContent.Create(new
            {
                id = 555666777,
                gateway = "MBBank",
                transferType = "in",
                transferAmount = order.TotalAmount,
                content = $"LATE {order.OrderCode}"
            })
        };
        whReq.Headers.TryAddWithoutValidation("Authorization", $"Apikey {TestWebhookApiKey}");
        var whResp = await client.SendAsync(whReq);
        Assert.Equal(HttpStatusCode.OK, whResp.StatusCode);
        var whResult = await whResp.Content.ReadFromJsonAsync<SepayWebhookResultDto>(JsonOptions);
        Assert.False(whResult!.Success);
        Assert.Equal("late_payment_reconciliation", whResult.Status);

        var statusAfter = await GetPaymentStatusWithTokenAsync(client, order.OrderCode, order.TrackingToken!);
        Assert.Equal("UNPAID", statusAfter!.PaymentStatus);
        Assert.Equal("CANCELLED", statusAfter.OrderStatus);
    }

    [Fact]
    public async Task CartMerge_ZeroStockIsUnavailableNotQtyOne_AndQuoteBoundariesAndPriceChangedWork()
    {
        using var factory = await CreateSeededFactoryAsync();
        using var client = factory.CreateClient();

        Guid variantId;
        Guid zeroStockVariantId;
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var v1 = await db.ProductVariants.FirstAsync(x => x.Sku == "GVN-PADOBS-BLK");
            variantId = v1.Id;

            var p = await db.Products.FirstAsync(x => x.Slug == "gearvn-pad-obsidian");
            var vZero = new Gearvn.Core.Entities.ProductVariant
            {
                ProductId = p.Id,
                Sku = "GVN-PADOBS-OUT",
                VariantCode = "pad-out",
                Name = "Out of stock edition",
                PriceOverride = 999_999L,
                StockQty = 5,
                IsActive = true
            };
            db.ProductVariants.Add(vZero);
            await db.SaveChangesAsync();
            zeroStockVariantId = vZero.Id;
        }

        // Guest adds vZero while stock=5, then stock drops to 0 before merge
        const string guestSession = "merge-zero-sess-01";
        using var guestClient = factory.CreateClient();
        guestClient.DefaultRequestHeaders.Add("X-Cart-Session", guestSession);
        var addRes = await guestClient.PostAsJsonAsync("/api/cart/items", new AddCartItemRequest { VariantId = zeroStockVariantId, Quantity = 2 });
        Assert.Equal(HttpStatusCode.OK, addRes.StatusCode);

        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var v = await db.ProductVariants.FirstAsync(x => x.Id == zeroStockVariantId);
            v.StockQty = 0;
            await db.SaveChangesAsync();
        }

        // Register user & merge guest cart
        var reg = await (await client.PostAsJsonAsync("/api/auth/register", new RegisterRequest
        {
            Email = "mergezero@gearvn.vn",
            Password = "Password123!",
            FullName = "Merge Zero User"
        })).Content.ReadFromJsonAsync<AuthResponse>(JsonOptions);
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", reg!.AccessToken);

        var mergeResp = await client.PostAsJsonAsync("/api/cart/merge", new { sessionToken = guestSession });
        Assert.Equal(HttpStatusCode.OK, mergeResp.StatusCode);
        var mergedCart = await mergeResp.Content.ReadFromJsonAsync<CartDto>(JsonOptions);
        Assert.NotNull(mergedCart);
        Assert.True(mergedCart.HasUnavailableItems);
        var outItem = Assert.Single(mergedCart.Items, i => i.VariantId == zeroStockVariantId);
        Assert.True(outItem.IsUnavailable);
        Assert.Equal(0, mergedCart.Subtotal);
        Assert.Equal(0, mergedCart.TotalQuantity);

        // Quote boundaries: 0, 999_999, 1_000_000, 1_000_001
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var pad = await db.ProductVariants.FirstAsync(x => x.Id == variantId);
            pad.PriceOverride = 999_999L;
            await db.SaveChangesAsync();
        }

        var quote0 = await (await client.PostAsJsonAsync("/api/orders/quote", new OrderQuoteRequest { Items = [] }))
            .Content.ReadFromJsonAsync<OrderQuoteDto>(JsonOptions);
        Assert.Equal(0, quote0!.ShippingFee);

        var quote999 = await (await client.PostAsJsonAsync("/api/orders/quote", new OrderQuoteRequest
        {
            Items = [new CreateOrderItemRequest { VariantId = variantId, Quantity = 1 }]
        })).Content.ReadFromJsonAsync<OrderQuoteDto>(JsonOptions);
        Assert.Equal(999_999L, quote999!.Subtotal);
        Assert.False(quote999.IsFreeShipping);
        Assert.Equal(30_000L, quote999.ShippingFee);
        Assert.Equal(1L, quote999.RemainingForFreeShipping);

        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var pad = await db.ProductVariants.FirstAsync(x => x.Id == variantId);
            pad.PriceOverride = 1_000_000L;
            await db.SaveChangesAsync();
        }

        var quote1m = await (await client.PostAsJsonAsync("/api/orders/quote", new OrderQuoteRequest
        {
            Items = [new CreateOrderItemRequest { VariantId = variantId, Quantity = 1 }]
        })).Content.ReadFromJsonAsync<OrderQuoteDto>(JsonOptions);
        Assert.True(quote1m!.IsFreeShipping);
        Assert.Equal(0L, quote1m.ShippingFee);

        // ExpectedTotalAmount mismatch -> 409 PRICE_CHANGED
        var mismatchResp = await client.PostAsJsonAsync("/api/orders", new CreateOrderRequest
        {
            ShippingAddress = SampleAddress(),
            PaymentMethod = "COD",
            ExpectedTotalAmount = 500_000L,
            Items = [new CreateOrderItemRequest { VariantId = variantId, Quantity = 1 }]
        });
        Assert.Equal(HttpStatusCode.Conflict, mismatchResp.StatusCode);
        Assert.Contains("PRICE_CHANGED", await mismatchResp.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task Vouchers_AvailableListAndPerUserAndNewCustomerRules()
    {
        using var factory = await CreateSeededFactoryAsync();
        using var client = factory.CreateClient();

        Guid padVariantId;
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            padVariantId = (await db.ProductVariants.FirstAsync(x => x.Sku == "GVN-PADOBS-BLK")).Id;

            db.Vouchers.Add(new Gearvn.Core.Entities.Voucher
            {
                Code = "PRIVATE99",
                Description = "Private hidden code",
                DiscountType = "FIXED",
                DiscountValue = 50_000L,
                MinOrderValue = 0,
                UsageLimit = 10,
                ValidFrom = DateTime.UtcNow.AddDays(-1),
                ValidTo = DateTime.UtcNow.AddDays(30),
                IsActive = true,
                IsPublic = false
            });
            db.Vouchers.Add(new Gearvn.Core.Entities.Voucher
            {
                Code = "NEWUSER50",
                Description = "Chỉ khách mới, tối đa 1 lần",
                DiscountType = "FIXED",
                DiscountValue = 50_000L,
                MinOrderValue = 50_000L,
                UsageLimit = 10,
                MaxUsagePerUser = 1,
                NewCustomersOnly = true,
                ValidFrom = DateTime.UtcNow.AddDays(-1),
                ValidTo = DateTime.UtcNow.AddDays(30),
                IsActive = true,
                IsPublic = true
            });
            await db.SaveChangesAsync();
        }

        var reg = await (await client.PostAsJsonAsync("/api/auth/register", new RegisterRequest
        {
            Email = "newcust@gearvn.vn",
            Password = "Password123!",
            FullName = "New Customer"
        })).Content.ReadFromJsonAsync<AuthResponse>(JsonOptions);
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", reg!.AccessToken);

        // Private voucher must NOT appear in available list
        var availResp = await client.PostAsJsonAsync("/api/vouchers/available", new AvailableVouchersRequest
        {
            Subtotal = 200_000L
        });
        Assert.Equal(HttpStatusCode.OK, availResp.StatusCode);
        var avail = await availResp.Content.ReadFromJsonAsync<List<AvailableVoucherDto>>(JsonOptions);
        Assert.NotNull(avail);
        Assert.DoesNotContain(avail, v => v.Code == "PRIVATE99");
        Assert.Contains(avail, v => v.Code == "NEWUSER50" && v.IsEligible);

        // First order uses NEWUSER50 -> succeeds
        var firstOrder = await client.PostAsJsonAsync("/api/orders", new CreateOrderRequest
        {
            ShippingAddress = SampleAddress(),
            PaymentMethod = "COD",
            VoucherCode = "NEWUSER50",
            Items = [new CreateOrderItemRequest { VariantId = padVariantId, Quantity = 1 }]
        });
        Assert.Equal(HttpStatusCode.Created, firstOrder.StatusCode);

        // Second order using NEWUSER50 -> rejected (MaxUsagePerUser / NewCustomersOnly)
        var secondOrder = await client.PostAsJsonAsync("/api/orders", new CreateOrderRequest
        {
            ShippingAddress = SampleAddress(),
            PaymentMethod = "COD",
            VoucherCode = "NEWUSER50",
            Items = [new CreateOrderItemRequest { VariantId = padVariantId, Quantity = 1 }]
        });
        Assert.Equal(HttpStatusCode.BadRequest, secondOrder.StatusCode);
    }

    private static async Task<OrderPaymentStatusDto?> GetPaymentStatusWithTokenAsync(
        HttpClient client,
        string orderCode,
        string trackingToken)
    {
        using var req = new HttpRequestMessage(HttpMethod.Get, $"/api/orders/{orderCode}/payment-status");
        req.Headers.Add("X-Order-Tracking-Token", trackingToken);
        var resp = await client.SendAsync(req);
        resp.EnsureSuccessStatusCode();
        return await resp.Content.ReadFromJsonAsync<OrderPaymentStatusDto>(JsonOptions);
    }

    private static ShippingAddressDto SampleAddress() => new()
    {
        ReceiverName = "Nguyen Van A",
        Phone = "0901234567",
        ProvinceCity = "TP.HCM",
        District = "Quan 1",
        Ward = "Ben Nghe",
        StreetDetail = "78 Hoang Hoa Tham"
    };

    private static async Task<GearvnCommerceWebApplicationFactory> CreateSeededFactoryAsync(bool sandboxMode = false)
    {
        var factory = new GearvnCommerceWebApplicationFactory(sandboxMode);
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        await GearvnDbSeeder.SeedAsync(db, NullLogger.Instance);
        return factory;
    }

    private sealed class GearvnCommerceWebApplicationFactory : WebApplicationFactory<Program>
    {
        private readonly string _dbName = $"gearvn-commerce-test-{Guid.NewGuid():N}";
        private readonly bool _sandboxMode;

        public GearvnCommerceWebApplicationFactory(bool sandboxMode = false)
        {
            _sandboxMode = sandboxMode;
        }

        protected override void ConfigureWebHost(IWebHostBuilder builder)
        {
            builder.UseEnvironment("Testing");
            builder.UseSetting("ConnectionStrings:DefaultConnection", string.Empty);
            builder.UseSetting("Jwt:SecretKey", "gearvn-super-secret-test-signing-key-2026-min-32-bytes!");
            builder.UseSetting("Jwt:Issuer", "Gearvn.Api");
            builder.UseSetting("Jwt:Audience", "Gearvn.Web");
            builder.UseSetting("SePay:SandboxMode", _sandboxMode ? "true" : "false");
            builder.UseSetting("SePay:BankCode", "MB");
            builder.UseSetting("SePay:AccountNumber", TestAccountNumber);
            builder.UseSetting("SePay:AccountName", "GEARVN ATELIER");
            builder.UseSetting("SePay:WebhookApiKey", TestWebhookApiKey);
            builder.UseSetting("SePay:Sandbox:BankCode", "MB");
            builder.UseSetting("SePay:Sandbox:AccountNumber", TestSandboxAccountNumber);
            builder.UseSetting("SePay:Sandbox:AccountName", "KIEU VAN LICH (SANDBOX)");
            builder.UseSetting("SePay:Sandbox:WebhookApiKey", TestSandboxWebhookApiKey);

            builder.ConfigureServices(services =>
            {
                services.RemoveAll<DbContextOptions<AppDbContext>>();
                services.RemoveAll<IDbContextOptionsConfiguration<AppDbContext>>();
                services.RemoveAll<AppDbContext>();
                services.AddDbContext<AppDbContext>(opt => opt.UseInMemoryDatabase(_dbName));
            });
        }
    }
}
