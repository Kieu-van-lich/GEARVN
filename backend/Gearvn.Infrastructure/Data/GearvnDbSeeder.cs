using Gearvn.Core.Constants;
using Gearvn.Core.Entities;
using Gearvn.Core.Validation;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace Gearvn.Infrastructure.Data;

public static class GearvnDbSeeder
{
    public static async Task SeedAsync(AppDbContext db, ILogger logger, CancellationToken ct = default)
    {
        await SeedUsersAsync(db, logger, ct);
        var categoriesBySlug = await SeedCategoriesAsync(db, logger, ct);
        await SeedProductsAsync(db, categoriesBySlug, logger, ct);
        var productsBySlug = await db.Products.Include(p => p.Category).ToDictionaryAsync(p => p.Slug, StringComparer.OrdinalIgnoreCase, ct);
        await SeedVariantsAndImagesAsync(db, productsBySlug, logger, ct);
        await RefreshSeededProductSearchIndexAsync(db, ct);
        await SeedCustomizerCatalogAsync(db, productsBySlug, logger, ct);
        await SeedVouchersAsync(db, logger, ct);
        var showroomsBySlug = await SeedShowroomsAsync(db, logger, ct);
        await SeedExperienceStationsAsync(db, showroomsBySlug, logger, ct);
    }

    private static async Task SeedUsersAsync(AppDbContext db, ILogger logger, CancellationToken ct)
    {
        var existingEmails = await db.Users
            .Select(u => u.Email)
            .ToListAsync(ct);
        var emailSet = new HashSet<string>(existingEmails, StringComparer.OrdinalIgnoreCase);

        var seedUsers = new (string Email, string Password, string FullName, string Role, string Phone)[]
        {
            ("admin@gearvn.vn", "Admin@123!", "GEARVN System Admin", RoleNames.Admin, "0901000001"),
            ("staff@gearvn.vn", "Staff@123!", "GEARVN Showroom Staff", RoleNames.Staff, "0901000002"),
            ("customer@gearvn.vn", "Customer@123!", "Nguyễn Minh Quân", RoleNames.Customer, "0908412889")
        };

        var added = 0;
        var now = DateTime.UtcNow;
        foreach (var item in seedUsers)
        {
            if (emailSet.Contains(item.Email))
            {
                continue;
            }

            db.Users.Add(new User
            {
                Email = item.Email,
                PasswordHash = BCrypt.Net.BCrypt.HashPassword(item.Password),
                FullName = item.FullName,
                Phone = item.Phone,
                Role = item.Role,
                CreatedAt = now,
                UpdatedAt = now
            });
            added++;
        }

        if (added > 0)
        {
            await db.SaveChangesAsync(ct);
        }

        logger.LogInformation("Seed Users: +{Added} (total {Total})", added, await db.Users.CountAsync(ct));
    }

    private static async Task<Dictionary<string, Category>> SeedCategoriesAsync(
        AppDbContext db,
        ILogger logger,
        CancellationToken ct)
    {
        var existing = await db.Categories.ToListAsync(ct);
        var bySlug = existing.ToDictionary(c => c.Slug, StringComparer.OrdinalIgnoreCase);

        var definitions = new[]
        {
            new Category
            {
                Slug = "ban-phim-co",
                Name = "Bàn phím cơ",
                Description = "Custom CNC, Gasket Mount, Rapid Trigger & Hot-swap 5-pin",
                SortOrder = 1,
                IsActive = true,
                SpecSchemaJson = """{"fields":[{"key":"layout","label":"Layout","values":["65%","75%"]},{"key":"switchType","label":"Switch","values":["Linear","Tactile","Hall Effect"]},{"key":"mount","label":"Cấu trúc","values":["Gasket Mount","Top Mount"]},{"key":"connection","label":"Kết nối","values":["Tri-mode 2.4GHz","Có dây 8000Hz"]}]}"""
            },
            new Category
            {
                Slug = "chuot-gaming",
                Name = "Chuột Gaming",
                Description = "Siêu nhẹ dưới 50g, cảm biến PAW3950, polling rate 8.000 Hz",
                SortOrder = 2,
                IsActive = true,
                SpecSchemaJson = """{"fields":[{"key":"weightG","label":"Trọng lượng (g)","type":"number"},{"key":"weightClass","label":"Phân khúc","values":["< 50g","50g – 65g"]},{"key":"pollingRate","label":"Polling Rate","values":["4000Hz","8000Hz"]},{"key":"gripShape","label":"Dáng cầm","values":["Đối xứng","Công thái học"]}]}"""
            },
            new Category
            {
                Slug = "tai-nghe",
                Name = "Tai nghe",
                Description = "Titanium Open-back 50mm Beryllium & Studio Planar Closed-back",
                SortOrder = 3,
                IsActive = true,
                SpecSchemaJson = """{"fields":[{"key":"acousticType","label":"Âm học","values":["Open-back","Closed-back"]},{"key":"driverType","label":"Driver","values":["Beryllium 50mm","Planar 45mm"]},{"key":"weightG","label":"Trọng lượng (g)","type":"number"}]}"""
            },
            new Category
            {
                Slug = "lot-chuot",
                Name = "Lót chuột",
                Description = "Đế Poron Nhật Bản & Kính cường lực Aluminosilicate",
                SortOrder = 4,
                IsActive = true,
                SpecSchemaJson = """{"fields":[{"key":"size","label":"Kích thước","values":["490 x 420 mm","450 x 400 mm"]},{"key":"surface","label":"Bề mặt","values":["Control Poron","Kính Speed"]}]}"""
            },
            new Category
            {
                Slug = "gia-do-laptop",
                Name = "Giá đỡ Laptop",
                Description = "Nhôm CNC nguyên khối 6 góc & Hợp kim gấp gọn du lịch",
                SortOrder = 5,
                IsActive = true,
                SpecSchemaJson = """{"fields":[{"key":"material","label":"Chất liệu","values":["Nhôm CNC nguyên khối","Hợp kim gập gọn"]},{"key":"angle","label":"Góc nghiêng","values":["6 cấp độ","4 cấp độ"]},{"key":"weightG","label":"Trọng lượng (g)","type":"number"}]}"""
            }
        };

        var added = 0;
        foreach (var cat in definitions)
        {
            if (bySlug.ContainsKey(cat.Slug))
            {
                continue;
            }

            db.Categories.Add(cat);
            bySlug[cat.Slug] = cat;
            added++;
        }

        if (added > 0)
        {
            await db.SaveChangesAsync(ct);
        }

        logger.LogInformation("Seed Categories: +{Added} (total {Total})", added, bySlug.Count);
        return bySlug;
    }

    private static async Task<Dictionary<string, Product>> SeedProductsAsync(
        AppDbContext db,
        Dictionary<string, Category> categoriesBySlug,
        ILogger logger,
        CancellationToken ct)
    {
        var existing = await db.Products.ToListAsync(ct);
        var bySlug = existing.ToDictionary(p => p.Slug, StringComparer.OrdinalIgnoreCase);

        var definitions = new (
            string Slug,
            string CategorySlug,
            string Name,
            string Brand,
            long BasePrice,
            bool IsCustomizable3D,
            bool IsExperienceable,
            string Model3DType,
            string? Model3DUrl,
            string ShortDesc,
            string DescriptionMd,
            string SpecsJson)[]
        {
            (
                "gearvn-k75-pro",
                "ban-phim-co",
                "GEARVN K-75 CNC Custom",
                "GEARVN Atelier",
                1_072_500L,
                true,
                true,
                "KEYBOARD_75",
                null,
                "Kit bàn phím cơ 75% phay CNC nhôm 6063 nguyên khối, tạ đồng PVD, Gasket Mount và núm xoay đa năng.",
                "K-75 được gia công CNC 5 trục từ nhôm hàng không 6063, tích hợp cấu trúc Gasket silicone kép, PCB 1.2mm flex-cut hỗ trợ Hot-swap 5-pin và kết nối Tri-mode 2.4GHz độ trễ thấp.",
                """{"layout":"75%","switchType":"Linear","weightG":1680,"mount":"Gasket Mount","connection":"Tri-mode 2.4GHz","caseMaterial":"Nhôm CNC 6063 + Tạ đồng","hotSwap":"5-pin Kailh Socket","battery":"4.000 mAh (kép)"}"""
            ),
            (
                "gearvn-arc-01",
                "tai-nghe",
                "GEARVN ARC-01 Titanium",
                "GEARVN Acoustic",
                2_190_000L,
                true,
                true,
                "HEADPHONE_ARC",
                null,
                "Tai nghe kiểm âm không gian mở phay từ Titanium Grade-5, màng loa Beryllium 50mm và da cừu Ý.",
                "Di sản âm học flagship từ nền tảng ARC-01: buồng âm Ti-6Al-4V triệt tiêu rung chấn, dải tần 5 Hz – 52 kHz với độ méo hài tổng dưới 0.04%, lắp ráp mô-đun bảo dưỡng trọn đời.",
                """{"acousticType":"Open-back","driverType":"Beryllium 50mm","weightG":365,"impedance":"32 Ohm","frequencyResponse":"5 Hz - 52 kHz","earpads":"Da cừu Ý hít nam châm"}"""
            ),
            (
                "gearvn-m1-pro",
                "chuot-gaming",
                "GEARVN M1 Pro 8K",
                "GEARVN Esports",
                672_500L,
                true,
                true,
                "MOUSE_PRO",
                null,
                "Chuột không dây siêu nhẹ 49g vỏ hợp kim magie-nhựa cao cấp, cảm biến PAW3950 và receiver 8K Hz.",
                "Thiết kế đối xứng cho kiểu cầm Claw và Fingertip, trang bị switch quang học Omron không double-click và feet PTFE nguyên chất bo tròn 0.8mm.",
                """{"weightG":49,"weightClass":"< 50g","pollingRate":"8000Hz","gripShape":"Đối xứng","sensor":"PixArt PAW3950 (30.000 DPI)","mainSwitch":"Optical 100M lần nhấn"}"""
            ),
            (
                "gearvn-k65-he",
                "ban-phim-co",
                "GEARVN K-65 Hall Effect",
                "GEARVN Esports",
                872_500L,
                true,
                true,
                "KEYBOARD_65",
                null,
                "Bàn phím từ tính Hall Effect chuyên Valorant/CS2, hành trình kích hoạt tùy chỉnh 0.1mm – 4.0mm, True 8K.",
                "Top Mount cứng cáp tối ưu phản hồi tức thì cho game FPS chuyên nghiệp. Hỗ trợ SOCD / Rapid Trigger qua web driver không cần cài phần mềm nặng.",
                """{"layout":"65%","switchType":"Hall Effect","weightG":1320,"mount":"Top Mount","connection":"Có dây 8000Hz","rapidTrigger":"0.1mm - 4.0mm","plate":"Nhôm Anodized CNC"}"""
            ),
            (
                "gearvn-m2-ergo",
                "chuot-gaming",
                "GEARVN M2 Ergo Pro",
                "GEARVN Esports",
                597_500L,
                false,
                true,
                "NONE",
                null,
                "Form công thái học ôm lòng bàn tay (Palm Grip), trọng lượng 56g, cảm biến PAW3950 và pin 90 giờ.",
                "Phù hợp cho game thủ chơi thời gian dài hoặc tay kích thước trung bình đến lớn, giữ cổ tay tự nhiên không mỏi.",
                """{"weightG":56,"weightClass":"50g - 65g","pollingRate":"4000Hz","gripShape":"Công thái học","sensor":"PixArt PAW3950","battery":"90 giờ (1000Hz)"}"""
            ),
            (
                "gearvn-arc-studio",
                "tai-nghe",
                "GEARVN Studio Planar Closed",
                "GEARVN Acoustic",
                649_000L,
                false,
                true,
                "NONE",
                null,
                "Tai nghe Planar Magnetic 45mm dạng đóng (Closed-back) cách âm thụ động -26dB cho phòng net & stream.",
                "Âm bass xuống sâu, chi tiết tách bạch tiếng bước chân trong môi trường có tiếng ồn mà không cần chống ồn chủ động làm méo âm.",
                """{"acousticType":"Closed-back","driverType":"Planar 45mm","weightG":340,"impedance":"32 Ohm","isolation":"-26 dB thụ động","cable":"3.5mm + Mic Boom tháo rời"}"""
            ),
            (
                "gearvn-pad-obsidian",
                "lot-chuot",
                "Lót chuột GEARVN Obsidian Control XL",
                "GEARVN Surface",
                69_000L,
                false,
                true,
                "NONE",
                null,
                "Bề mặt vải dệt mật độ cao kiểm soát điểm dừng (Stopping Power) chuẩn xác, đế Poron XSoft 4mm bám bàn.",
                "Viền may chìm thấp hơn bề mặt vải 0.5mm giúp cổ tay lướt êm không bị cấn khi vẩy chuột biên độ lớn.",
                """{"size":"490 x 420 mm","surface":"Control Poron","thickness":"4.0 mm","stitching":"Khâu chìm dưới bề mặt"}"""
            ),
            (
                "gearvn-pad-speed",
                "lot-chuot",
                "Lót chuột Kính GEARVN Glass Speed",
                "GEARVN Surface",
                1_890_000L,
                false,
                true,
                "NONE",
                null,
                "Bề mặt kính cường lực Aluminosilicate khắc vi hạt cho độ trơn mượt tuyệt đối và độ bền vĩnh cửu.",
                "Không bị ảnh hưởng bởi độ ẩm thời tiết Việt Nam, đi kèm đế silicone nguyên tấm chống trượt và 40 chấm feet PTFE.",
                """{"size":"450 x 400 mm","surface":"Kính Speed","thickness":"3.0 mm (Kính 2mm + Đế 1mm)","edge":"2.5D CNC bo tròn"}"""
            ),
            (
                "gearvn-stand-cnc",
                "gia-do-laptop",
                "Giá đỡ Laptop GEARVN Monolith CNC",
                "GEARVN Workspace",
                129_000L,
                false,
                false,
                "NONE",
                null,
                "Khung nhôm nguyên khối Anodized chịu tải 8kg, tối ưu tản nhiệt gầm máy và nâng tầm màn hình chuẩn công thái học.",
                "Tích hợp đệm silicone chống xước mặt đáy laptop, khe luồn dây gọn gàng phía sau phù hợp setup bàn làm việc tối giản.",
                """{"material":"Nhôm CNC nguyên khối","angle":"6 cấp độ","maxLoad":"8 kg (Laptop 13 - 17 inch)","weightG":620}"""
            ),
            (
                "gearvn-stand-fold",
                "gia-do-laptop",
                "Giá đỡ Laptop GEARVN Slim Fold",
                "GEARVN Workspace",
                59_000L,
                false,
                false,
                "NONE",
                null,
                "Giá đỡ hợp kim nhôm gập phẳng dày chỉ 4mm, bỏ vừa túi chống sốc mang theo di chuyển mỗi ngày.",
                "Cơ cấu khóa chốt thép không gỉ 4 cấp độ chắc chắn khi gõ phím trực tiếp trên laptop.",
                """{"material":"Hợp kim gập gọn","angle":"4 cấp độ","maxLoad":"5 kg","weightG":180}"""
            )
        };

        var added = 0;
        var updated = 0;
        var now = DateTime.UtcNow;
        foreach (var item in definitions)
        {
            if (bySlug.TryGetValue(item.Slug, out var existingProduct))
            {
                if (existingProduct.BasePrice != item.BasePrice ||
                    existingProduct.IsCustomizable3D != item.IsCustomizable3D ||
                    existingProduct.IsExperienceable != item.IsExperienceable ||
                    !string.Equals(existingProduct.Model3DType, item.Model3DType, StringComparison.Ordinal) ||
                    !string.Equals(existingProduct.Model3DUrl, item.Model3DUrl, StringComparison.Ordinal))
                {
                    existingProduct.BasePrice = item.BasePrice;
                    existingProduct.IsCustomizable3D = item.IsCustomizable3D;
                    existingProduct.IsExperienceable = item.IsExperienceable;
                    existingProduct.Model3DType = item.Model3DType;
                    existingProduct.Model3DUrl = item.Model3DUrl;
                    updated++;
                }
                continue;
            }

            var product = new Product
            {
                CategoryId = categoriesBySlug[item.CategorySlug].Id,
                Slug = item.Slug,
                Name = item.Name,
                Brand = item.Brand,
                BasePrice = item.BasePrice,
                ShortDesc = item.ShortDesc,
                DescriptionMd = item.DescriptionMd,
                SpecsJson = item.SpecsJson,
                IsCustomizable3D = item.IsCustomizable3D,
                IsExperienceable = item.IsExperienceable,
                Model3DType = item.Model3DType,
                Model3DUrl = item.Model3DUrl,
                Status = "ACTIVE",
                CreatedAt = now
            };

            db.Products.Add(product);
            bySlug[item.Slug] = product;
            added++;
        }

        if (added > 0 || updated > 0)
        {
            await db.SaveChangesAsync(ct);
        }

        logger.LogInformation("Seed Products: +{Added} (total {Total})", added, bySlug.Count);
        return bySlug;
    }

    private static async Task RefreshSeededProductSearchIndexAsync(AppDbContext db, CancellationToken ct)
    {
        var products = await db.Products
            .Include(p => p.Category)
            .Include(p => p.Variants)
            .ToListAsync(ct);

        var changed = false;
        foreach (var p in products)
        {
            var computed = VietnameseSearchNormalizer.BuildProductSearchText(
                p.Name,
                p.Slug,
                p.Brand,
                p.Category?.Name,
                p.Category?.Slug,
                p.ShortDesc,
                p.SpecsJson,
                p.Variants.Select(v => v.Sku));
            if (!string.Equals(p.SearchNormalized, computed, StringComparison.Ordinal))
            {
                p.SearchNormalized = computed;
                changed = true;
            }
        }

        if (changed)
        {
            await db.SaveChangesAsync(ct);
        }
    }

    private static async Task SeedVariantsAndImagesAsync(
        AppDbContext db,
        Dictionary<string, Product> productsBySlug,
        ILogger logger,
        CancellationToken ct)
    {
        var existingVariants = (await db.ProductVariants.ToListAsync(ct))
            .ToDictionary(v => v.Sku, StringComparer.OrdinalIgnoreCase);

        var variantDefs = new (
            string ProductSlug,
            string Sku,
            string VariantCode,
            string Name,
            string Primary,
            string Accent,
            long? PriceOverride,
            int StockQty,
            string PbrConfigJson)[]
        {
            ("gearvn-k75-pro", "GVN-K75-OBS", "k75-obsidian", "Obsidian Vermilion", "#2B2B30", "#D84A2E", 1_072_500L, 14, """{"metalness":0.88,"roughness":0.30}"""),
            ("gearvn-k75-pro", "GVN-K75-TIT", "k75-titanium", "Raw Titanium Silver", "#B4B4AE", "#C89B6E", 1_147_500L, 8, """{"metalness":0.94,"roughness":0.24}"""),
            ("gearvn-k75-pro", "GVN-K75-EWH", "k75-ewhite", "Alabaster E-White", "#EAE6DD", "#22242A", 1_122_500L, 5, """{"metalness":0.12,"roughness":0.42}"""),

            ("gearvn-arc-01", "GVN-ARC01-OBS", "obsidian-vermilion", "Obsidian Vermilion", "#4E4C49", "#C9522B", 2_190_000L, 6, """{"metalness":0.90,"roughness":0.25}"""),
            ("gearvn-arc-01", "GVN-ARC01-RAW", "raw-titanium", "Raw Titanium", "#B8B7B2", "#C89B6E", 2_240_000L, 4, """{"metalness":0.94,"roughness":0.23}"""),
            ("gearvn-arc-01", "GVN-ARC01-COB", "cobalt-nocturne", "Cobalt Nocturne", "#23252A", "#4D82B8", 2_190_000L, 9, """{"metalness":0.87,"roughness":0.33}"""),
            ("gearvn-arc-01", "GVN-ARC01-SAG", "sage-mineral", "Sage Mineral", "#6E7B71", "#B5835A", 2_290_000L, 3, """{"metalness":0.88,"roughness":0.28}"""),

            ("gearvn-m1-pro", "GVN-M1P-CAR", "m1-carbon", "Carbon Vermilion", "#1E1F24", "#D84A2E", 672_500L, 22, """{"metalness":0.38,"roughness":0.36}"""),
            ("gearvn-m1-pro", "GVN-M1P-CHK", "m1-chalk", "Chalk White", "#ECE8DF", "#D84A2E", 697_500L, 12, """{"metalness":0.08,"roughness":0.38}"""),
            ("gearvn-m1-pro", "GVN-M1P-COB", "m1-cobalt", "Nocturne Blue", "#253346", "#4D82B8", 672_500L, 15, """{"metalness":0.35,"roughness":0.34}"""),

            ("gearvn-k65-he", "GVN-K65-STL", "k65-stealth", "Stealth Carbon", "#1A1B1F", "#EA5A3D", 872_500L, 18, """{"metalness":0.84,"roughness":0.30}"""),
            ("gearvn-k65-he", "GVN-K65-FRS", "k65-frost", "Frost Titanium", "#9EA2A8", "#4D82B8", 922_500L, 7, """{"metalness":0.90,"roughness":0.26}"""),

            ("gearvn-m2-ergo", "GVN-M2E-SLT", "m2-slate", "Matte Slate", "#2A2C32", "#C89B6E", 597_500L, 16, """{"metalness":0.28,"roughness":0.36}"""),
            ("gearvn-m2-ergo", "GVN-M2E-SAG", "m2-sage", "Sage Mineral", "#5F6D63", "#B5835A", 622_500L, 6, """{"metalness":0.28,"roughness":0.36}"""),

            ("gearvn-arc-studio", "GVN-ARCST-GRF", "st-dark", "Anodized Graphite", "#202227", "#D84A2E", 649_000L, 11, """{"metalness":0.82,"roughness":0.32}"""),

            ("gearvn-pad-obsidian", "GVN-PADOBS-BLK", "pad-black", "Obsidian Đen", "#17171B", "#D84A2E", 69_000L, 40, """{"surface":"poron-control"}"""),
            ("gearvn-pad-obsidian", "GVN-PADOBS-RED", "pad-vermilion", "Signal Red", "#7A271B", "#D84A2E", 74_000L, 19, """{"surface":"poron-control"}"""),

            ("gearvn-pad-speed", "GVN-PADGLS-OBS", "glass-obsidian", "Smoked Black Glass", "#141519", "#4D82B8", 1_890_000L, 14, """{"surface":"aluminosilicate-glass"}"""),
            ("gearvn-pad-speed", "GVN-PADGLS-ALB", "glass-alabaster", "Frosted Alabaster", "#DAD6CC", "#D84A2E", 1_990_000L, 9, """{"surface":"aluminosilicate-glass"}"""),

            ("gearvn-stand-cnc", "GVN-STDCNC-OBS", "stand-space", "Space Obsidian", "#2B2D33", "#D84A2E", 129_000L, 25, """{"metalness":0.85,"roughness":0.28}"""),
            ("gearvn-stand-cnc", "GVN-STDCNC-SLV", "stand-silver", "Raw Silver", "#BFC1C4", "#C89B6E", 129_000L, 20, """{"metalness":0.92,"roughness":0.22}"""),

            ("gearvn-stand-fold", "GVN-STDFLD-GRF", "fold-dark", "Matte Graphite", "#34363C", "#9E9A91", 59_000L, 34, """{"metalness":0.78,"roughness":0.35}""")
        };

        var variantsAdded = 0;
        var variantsUpdated = 0;
        foreach (var v in variantDefs)
        {
            if (existingVariants.TryGetValue(v.Sku, out var existingVariant))
            {
                if (existingVariant.PriceOverride != v.PriceOverride)
                {
                    existingVariant.PriceOverride = v.PriceOverride;
                    variantsUpdated++;
                }
                continue;
            }

            var createdVariant = new ProductVariant
            {
                ProductId = productsBySlug[v.ProductSlug].Id,
                Sku = v.Sku,
                VariantCode = v.VariantCode,
                Name = v.Name,
                SwatchPrimary = v.Primary,
                SwatchAccent = v.Accent,
                PbrConfigJson = v.PbrConfigJson,
                PriceOverride = v.PriceOverride,
                StockQty = v.StockQty,
                IsActive = true
            };
            db.ProductVariants.Add(createdVariant);
            existingVariants[v.Sku] = createdVariant;
            variantsAdded++;
        }

        if (variantsAdded > 0 || variantsUpdated > 0)
        {
            await db.SaveChangesAsync(ct);
        }

        var variantsBySku = await db.ProductVariants.ToDictionaryAsync(v => v.Sku, StringComparer.OrdinalIgnoreCase, ct);
        var existingImages = await db.ProductImages.ToListAsync(ct);

        var imageDefs = new (string ProductSlug, string? VariantSku, string Url, string AltText, int SortOrder, bool IsPrimary)[]
        {
            // 1. GEARVN ARC-01 Titanium (5)
            ("gearvn-arc-01", "GVN-ARC01-OBS", "/images/products/gearvn-arc-01/01-profile.webp", "GEARVN ARC-01 Titanium Obsidian Vermilion", 1, true),
            ("gearvn-arc-01", "GVN-ARC01-RAW", "/images/products/gearvn-arc-01/02-material.webp", "Khung Titanium Grade-5 phay CNC & đệm da cừu Ý", 2, false),
            ("gearvn-arc-01", "GVN-ARC01-COB", "/images/products/gearvn-arc-01/03-construction.webp", "Cấu trúc mô-đun bảo dưỡng trọn đời ARC-01", 3, false),
            ("gearvn-arc-01", null, "/images/products/gearvn-arc-01/04-lifestyle.webp", "Không gian nghe kiểm âm GEARVN Acoustic", 4, false),
            ("gearvn-arc-01", "GVN-ARC01-SAG", "/images/products/gearvn-arc-01/05-case.webp", "Hộp bảo vệ cứng và phụ kiện cáp Balanced", 5, false),

            // 2. GEARVN K-75 CNC Custom (6)
            ("gearvn-k75-pro", "GVN-K75-OBS", "/images/products/gearvn-k75-pro/01-obsidian.webp", "GEARVN K-75 CNC Obsidian điểm đỏ son trên travertine", 1, true),
            ("gearvn-k75-pro", "GVN-K75-EWH", "/images/products/gearvn-k75-pro/02-ewhite.webp", "GEARVN K-75 CNC Alabaster E-White trắng sứ", 2, false),
            ("gearvn-k75-pro", "GVN-K75-TIT", "/images/products/gearvn-k75-pro/03-titanium.webp", "GEARVN K-75 CNC Raw Titanium bạc thổi hạt", 3, false),
            ("gearvn-k75-pro", null, "/images/products/gearvn-k75-pro/04-detail-right.webp", "Cận cảnh núm xoay khía răng cưa & cụm phím điều hướng", 4, false),
            ("gearvn-k75-pro", null, "/images/products/gearvn-k75-pro/05-switches.webp", "Switch cơ học hot-swap 5-pin & stab cân wire tại xưởng", 5, false),
            ("gearvn-k75-pro", null, "/images/products/gearvn-k75-pro/06-exploded-slate.webp", "Giải phẫu nội thất Gasket Mount K-75 trên đá phiến", 6, false),

            // 3. GEARVN K-65 Hall Effect (6)
            ("gearvn-k65-he", "GVN-K65-STL", "/images/products/gearvn-k65-he/01-stealth.webp", "GEARVN K-65 Hall Effect Stealth Carbon trên travertine", 1, true),
            ("gearvn-k65-he", "GVN-K65-FRS", "/images/products/gearvn-k65-he/02-frost.webp", "GEARVN K-65 Hall Effect Frost Titanium bạc xước", 2, false),
            ("gearvn-k65-he", null, "/images/products/gearvn-k65-he/03-detail-right.webp", "Cận cảnh vát chamfer CNC góc phải Stealth Carbon", 3, false),
            ("gearvn-k65-he", null, "/images/products/gearvn-k65-he/04-sunlight.webp", "Ánh sáng tự nhiên tôn nổi kết cấu PBT double-shot", 4, false),
            ("gearvn-k65-he", null, "/images/products/gearvn-k65-he/05-switch-anatomy.webp", "Giải phẫu switch từ tính Hall Effect & cảm biến nam châm", 5, false),
            ("gearvn-k65-he", null, "/images/products/gearvn-k65-he/06-exploded.webp", "Cấu trúc Top Mount plate cứng & PCB True 8K", 6, false),

            // 4. GEARVN M1 Pro 8K (8)
            ("gearvn-m1-pro", "GVN-M1P-CAR", "/images/products/gearvn-m1-pro/01-carbon.webp", "GEARVN M1 Pro 8K Carbon Vermilion siêu nhẹ 49g", 1, true),
            ("gearvn-m1-pro", "GVN-M1P-CHK", "/images/products/gearvn-m1-pro/02-chalk.webp", "GEARVN M1 Pro 8K Chalk White phủ chống trượt", 2, false),
            ("gearvn-m1-pro", null, "/images/products/gearvn-m1-pro/03-bottom-macro.webp", "Cận cảnh mặt đáy khoét giảm trọng lượng & mắt đọc PAW3950", 3, false),
            ("gearvn-m1-pro", null, "/images/products/gearvn-m1-pro/04-parts-carbon.webp", "Tổ hợp vỏ carbon, switch quang Omron & nút hông", 4, false),
            ("gearvn-m1-pro", null, "/images/products/gearvn-m1-pro/05-scroll-macro.webp", "Cận cảnh cơ cấu con lăn CNC đỏ son & encoder TTC Gold", 5, false),
            ("gearvn-m1-pro", null, "/images/products/gearvn-m1-pro/06-components-flatlay.webp", "Sắp đặt toàn bộ linh kiện Esports bên trong M1 Pro 8K", 6, false),
            ("gearvn-m1-pro", null, "/images/products/gearvn-m1-pro/07-bottom-view.webp", "Mặt đáy cân bằng cùng feet PTFE nguyên chất bo tròn", 7, false),
            ("gearvn-m1-pro", null, "/images/products/gearvn-m1-pro/08-wheel-closeup.webp", "Cận cảnh bánh xe cuộn nhôm anodized & lốp cao su khía", 8, false),

            // 5. GEARVN M2 Ergo Pro (8)
            ("gearvn-m2-ergo", "GVN-M2E-SLT", "/images/products/gearvn-m2-ergo/01-slate.webp", "GEARVN M2 Ergo Pro Matte Slate công thái học 56g", 1, true),
            ("gearvn-m2-ergo", "GVN-M2E-SAG", "/images/products/gearvn-m2-ergo/02-copper-wheel.webp", "Phiên bản bánh xe cuộn đồng ấm & lớp phủ nhám mịn", 2, false),
            ("gearvn-m2-ergo", null, "/images/products/gearvn-m2-ergo/03-exploded-slate.webp", "Tách lớp linh kiện M2 Ergo Pro trên nền đá phiến", 3, false),
            ("gearvn-m2-ergo", null, "/images/products/gearvn-m2-ergo/04-warm-sunlight.webp", "Đường cong ôm trọn lòng bàn tay Palm Grip dưới nắng ấm", 4, false),
            ("gearvn-m2-ergo", null, "/images/products/gearvn-m2-ergo/05-side-profile.webp", "Góc nghiêng công thái học nâng đỡ cổ tay tự nhiên", 5, false),
            ("gearvn-m2-ergo", null, "/images/products/gearvn-m2-ergo/06-exploded-parts.webp", "Cụm bo mạch, pin 90 giờ & cảm biến PAW3950", 6, false),
            ("gearvn-m2-ergo", null, "/images/products/gearvn-m2-ergo/07-side-buttons.webp", "Cận cảnh cụm nút hông vát cạnh xám than vừa tầm ngón cái", 7, false),
            ("gearvn-m2-ergo", null, "/images/products/gearvn-m2-ergo/08-afternoon-sun.webp", "Hoàn thiện mờ chống bám vân tay khi làm việc & chơi game", 8, false),

            // 6. GEARVN Studio Planar Closed (7)
            ("gearvn-arc-studio", "GVN-ARCST-GRF", "/images/products/gearvn-arc-studio/01-travertine.webp", "GEARVN Studio Planar Closed Anodized Graphite trên travertine", 1, true),
            ("gearvn-arc-studio", null, "/images/products/gearvn-arc-studio/02-carry-case.webp", "Hộp đựng du lịch định hình & phụ kiện studio đi kèm", 2, false),
            ("gearvn-arc-studio", null, "/images/products/gearvn-arc-studio/03-planar-driver.webp", "Màng loa Planar Magnetic 45mm nam châm từ trường phẳng", 3, false),
            ("gearvn-arc-studio", null, "/images/products/gearvn-arc-studio/04-copper-ring.webp", "Cận cảnh buồng âm đóng Closed-back & vòng đồng viền cúp", 4, false),
            ("gearvn-arc-studio", null, "/images/products/gearvn-arc-studio/05-lifestyle.webp", "Trải nghiệm cách âm thụ động -26dB trong phiên làm việc", 5, false),
            ("gearvn-arc-studio", null, "/images/products/gearvn-arc-studio/06-boom-mic.webp", "Micro Boom rời thu âm giọng nói trong trẻo trên bàn slate", 6, false),
            ("gearvn-arc-studio", null, "/images/products/gearvn-arc-studio/07-exploded.webp", "Giải phẫu 6 lớp tiêu âm bên trong Studio Planar Closed", 7, false),

            // 7. Lót chuột GEARVN Obsidian Control XL (5)
            ("gearvn-pad-obsidian", "GVN-PADOBS-BLK", "/images/products/gearvn-pad-obsidian/01-travertine.webp", "Lót chuột GEARVN Obsidian Control XL đặt trên bệ đá travertine", 1, true),
            ("gearvn-pad-obsidian", "GVN-PADOBS-RED", "/images/products/gearvn-pad-obsidian/02-pair-m2.webp", "Phối cặp lót chuột Obsidian Control XL cùng chuột M2", 2, false),
            ("gearvn-pad-obsidian", null, "/images/products/gearvn-pad-obsidian/03-weave-macro.webp", "Macro bề mặt sợi dệt than chì mật độ cao chuẩn Stopping Power", 3, false),
            ("gearvn-pad-obsidian", null, "/images/products/gearvn-pad-obsidian/04-poron-base.webp", "Đế cao su Poron XSoft 4mm bám chắc mặt bàn thi đấu", 4, false),
            ("gearvn-pad-obsidian", null, "/images/products/gearvn-pad-obsidian/05-stitching-corner.webp", "Cận cảnh viền khâu chìm thấp hơn bề mặt vải 0.5mm", 5, false),

            // 8. Lót chuột Kính GEARVN Glass Speed (5)
            ("gearvn-pad-speed", "GVN-PADGLS-OBS", "/images/products/gearvn-pad-speed/01-travertine-corner.webp", "Lót chuột Kính GEARVN Glass Speed Smoked Black trên travertine", 1, true),
            ("gearvn-pad-speed", "GVN-PADGLS-ALB", "/images/products/gearvn-pad-speed/02-light-glide.webp", "Hiệu ứng phản chiếu ánh sáng trên kính khắc vi hạt Speed", 2, false),
            ("gearvn-pad-speed", null, "/images/products/gearvn-pad-speed/03-travertine-full.webp", "Toàn cảnh bề mặt kính Aluminosilicate 450 x 400 mm", 3, false),
            ("gearvn-pad-speed", null, "/images/products/gearvn-pad-speed/04-edge-silicone.webp", "Cạnh bo 2.5D CNC an toàn & lớp đế silicone nguyên tấm", 4, false),
            ("gearvn-pad-speed", null, "/images/products/gearvn-pad-speed/05-with-mouse.webp", "Trượt chuột siêu mượt cùng Glass Speed và chấm feet PTFE", 5, false),

            // 9. Giá đỡ Laptop GEARVN Monolith CNC (6)
            ("gearvn-stand-cnc", "GVN-STDCNC-OBS", "/images/products/gearvn-stand-cnc/01-six-level.webp", "Giá đỡ Laptop GEARVN Monolith CNC 6 cấp độ nâng chuẩn công thái học", 1, true),
            ("gearvn-stand-cnc", "GVN-STDCNC-SLV", "/images/products/gearvn-stand-cnc/02-angle-view.webp", "Phối cảnh nhôm nguyên khối phay CNC chịu tải 8kg", 2, false),
            ("gearvn-stand-cnc", null, "/images/products/gearvn-stand-cnc/03-side-fold.webp", "Cơ cấu thanh chống gấp gọn & khe thoáng tản nhiệt gầm máy", 3, false),
            ("gearvn-stand-cnc", null, "/images/products/gearvn-stand-cnc/04-hinge-macro.webp", "Cận cảnh bản lề thép chính xác & đệm silicone chống xước", 4, false),
            ("gearvn-stand-cnc", null, "/images/products/gearvn-stand-cnc/05-profile.webp", "Mặt bên cân đối nâng tầm góc nhìn bàn làm việc tối giản", 5, false),
            ("gearvn-stand-cnc", null, "/images/products/gearvn-stand-cnc/06-folded.webp", "Trạng thái xếp phẳng hoàn toàn dễ dàng cất giữ", 6, false),

            // 10. Giá đỡ Laptop GEARVN Slim Fold (10)
            ("gearvn-stand-fold", "GVN-STDFLD-GRF", "/images/products/gearvn-stand-fold/01-dual-fan-hero.webp", "Giá đỡ tản nhiệt Laptop GEARVN Slim Fold hai quạt chủ động", 1, true),
            ("gearvn-stand-fold", null, "/images/products/gearvn-stand-fold/02-laptop-on-stand.webp", "Nâng đỡ laptop gaming 16 inch với luồng gió đối lưu kép", 2, false),
            ("gearvn-stand-fold", null, "/images/products/gearvn-stand-fold/03-five-levels.webp", "Ray nâng đa nấc vững chắc khi thao tác trực tiếp", 3, false),
            ("gearvn-stand-fold", null, "/images/products/gearvn-stand-fold/04-folded-flat.webp", "Thiết kế gập phẳng siêu mỏng tiện mang theo di chuyển", 4, false),
            ("gearvn-stand-fold", null, "/images/products/gearvn-stand-fold/05-mesh-fan-macro.webp", "Cận cảnh lưới thép thông gió & viền quạt đồng tinh xảo", 5, false),
            ("gearvn-stand-fold", null, "/images/products/gearvn-stand-fold/06-components-flatlay.webp", "Toàn bộ mô-đun quạt kép, khung hợp kim & phụ kiện kết nối", 6, false),
            ("gearvn-stand-fold", null, "/images/products/gearvn-stand-fold/07-knob-usbc.webp", "Núm chỉnh tốc độ gió & cổng nguồn USB-C tiện lợi", 7, false),
            ("gearvn-stand-fold", null, "/images/products/gearvn-stand-fold/08-lifestyle-desk.webp", "Thiết lập bàn làm việc ánh sáng tự nhiên cùng Slim Fold", 8, false),
            ("gearvn-stand-fold", null, "/images/products/gearvn-stand-fold/09-travertine-hardware.webp", "Chi tiết phần cứng hợp kim trên bề mặt đá travertine", 9, false),
            ("gearvn-stand-fold", null, "/images/products/gearvn-stand-fold/10-adjust-rail.webp", "Cận cảnh ray chốt khóa thép không gỉ độ bền cao", 10, false)
        };

        var imagesAdded = 0;
        var imagesUpdated = 0;

        // Clean up any legacy image URLs (.jpg/.png or /assets/images/...) on the 10 seeded products
        var seededProductIds = productsBySlug.Values.Select(p => p.Id).ToHashSet();
        var expectedUrlSet = imageDefs
            .Select(i => (productsBySlug[i.ProductSlug].Id, i.Url))
            .ToHashSet();

        var staleRows = existingImages
            .Where(i => seededProductIds.Contains(i.ProductId) && !expectedUrlSet.Contains((i.ProductId, i.Url)))
            .ToList();
        if (staleRows.Count > 0)
        {
            db.ProductImages.RemoveRange(staleRows);
            existingImages = existingImages.Except(staleRows).ToList();
            imagesUpdated += staleRows.Count;
        }

        var imageMap = existingImages.ToDictionary(i => (i.ProductId, i.Url));

        foreach (var img in imageDefs)
        {
            var productId = productsBySlug[img.ProductSlug].Id;
            Guid? variantId = img.VariantSku is not null && variantsBySku.TryGetValue(img.VariantSku, out var v)
                ? v.Id
                : null;

            if (imageMap.TryGetValue((productId, img.Url), out var existingImg))
            {
                if (existingImg.VariantId != variantId ||
                    existingImg.AltText != img.AltText ||
                    existingImg.SortOrder != img.SortOrder ||
                    existingImg.IsPrimary != img.IsPrimary)
                {
                    existingImg.VariantId = variantId;
                    existingImg.AltText = img.AltText;
                    existingImg.SortOrder = img.SortOrder;
                    existingImg.IsPrimary = img.IsPrimary;
                    imagesUpdated++;
                }
                continue;
            }

            var createdImg = new ProductImage
            {
                ProductId = productId,
                VariantId = variantId,
                Url = img.Url,
                AltText = img.AltText,
                SortOrder = img.SortOrder,
                IsPrimary = img.IsPrimary
            };
            db.ProductImages.Add(createdImg);
            imageMap[(productId, img.Url)] = createdImg;
            imagesAdded++;
        }

        if (imagesAdded > 0 || imagesUpdated > 0)
        {
            await db.SaveChangesAsync(ct);
        }

        logger.LogInformation(
            "Seed Variants/Images: +{Variants} variants (total {TotalV}), +{Images} images (total {TotalI})",
            variantsAdded,
            variantsBySku.Count,
            imagesAdded,
            await db.ProductImages.CountAsync(ct));
    }

    private static async Task SeedCustomizerCatalogAsync(
        AppDbContext db,
        Dictionary<string, Product> productsBySlug,
        ILogger logger,
        CancellationToken ct)
    {
        var existingGroups = await db.CustomComponentGroups.ToListAsync(ct);
        var groupMap = existingGroups.ToDictionary(g => (g.ProductId, g.GroupKey));

        var groupDefs = new (string ProductSlug, string GroupKey, string Label, string SelectionType, bool IsRequired, int SortOrder)[]
        {
            // KEYBOARD_75 (GEARVN K-75 CNC Custom)
            ("gearvn-k75-pro", "caseFinish", "01. Vỏ Case & Tạ Đáy CNC", "SINGLE", true, 1),
            ("gearvn-k75-pro", "plate", "02. Tấm Định Vị (Plate)", "SINGLE", true, 2),
            ("gearvn-k75-pro", "switchType", "03. Bộ 82 Switch Cơ / Từ Tính", "SINGLE", true, 3),
            ("gearvn-k75-pro", "keycapAlpha", "04. Keycap Vùng Ký Tự (Alphas)", "SINGLE", true, 4),
            ("gearvn-k75-pro", "keycapMod", "05. Keycap Phím Chức Năng (Modifiers)", "SINGLE", true, 5),
            ("gearvn-k75-pro", "keycapAccent", "06. Keycap Điểm Nhấn & Chỉ Viền CNC", "SINGLE", true, 6),
            ("gearvn-k75-pro", "services", "07. Dịch Vụ Chế Tác Xưởng", "MULTI", false, 7),

            // HEADPHONE_ARC (GEARVN ARC-01 Titanium)
            ("gearvn-arc-01", "metalFinish", "01. Hợp Kim Khung Titanium Grade-5", "SINGLE", true, 1),
            ("gearvn-arc-01", "waveguideRing", "02. Vòng Dẫn Âm Anodized", "SINGLE", true, 2),
            ("gearvn-arc-01", "earpadLeather", "03. Đệm Da Cừu Ý & Lưới Âm Học", "SINGLE", true, 3),
            ("gearvn-arc-01", "cableKit", "04. Bộ Cáp Tham Chiếu & Phụ Kiện", "SINGLE", true, 4),
            ("gearvn-arc-01", "services", "05. Dịch Vụ Khắc Laser Độc Bản", "TEXT_INPUT", false, 5),

            // MOUSE_PRO (GEARVN M1 Pro 8K)
            ("gearvn-m1-pro", "shellFinish", "01. Lớp Phủ Vỏ Chuột 49g", "SINGLE", true, 1),
            ("gearvn-m1-pro", "scrollWheel", "02. Con Lăn & Vòng Encoder", "SINGLE", true, 2),
            ("gearvn-m1-pro", "sideButtons", "03. Cụm Nút Hông & Click", "SINGLE", true, 3),
            ("gearvn-m1-pro", "gripFeet", "04. Feet & Receiver 8000Hz", "SINGLE", true, 4),
            ("gearvn-m1-pro", "services", "05. Dịch Vụ Khắc Nickname", "TEXT_INPUT", false, 5),

            // KEYBOARD_65 (GEARVN K-65 Hall Effect)
            ("gearvn-k65-he", "caseFinish", "01. Vỏ Case Nhôm CNC 65% Top-Mount", "SINGLE", true, 1),
            ("gearvn-k65-he", "plate", "02. Tấm Định Vị Từ Tính (Plate)", "SINGLE", true, 2),
            ("gearvn-k65-he", "switchType", "03. Bộ 68 Switch Nam Châm Hall Effect", "SINGLE", true, 3),
            ("gearvn-k65-he", "keycapAlpha", "04. Keycap PBT Gaming 65%", "SINGLE", true, 4),
            ("gearvn-k65-he", "keycapAccent", "05. Cụm Phím Điều Hướng & Esc HE", "SINGLE", true, 5),
            ("gearvn-k65-he", "services", "06. Hiệu Chuẩn Rapid Trigger & Khắc Tên", "MULTI", false, 6)
        };

        var groupsAdded = 0;
        var groupsUpdated = 0;
        foreach (var gd in groupDefs)
        {
            var productId = productsBySlug[gd.ProductSlug].Id;
            if (groupMap.TryGetValue((productId, gd.GroupKey), out var existingGroup))
            {
                if (existingGroup.Label != gd.Label)
                {
                    existingGroup.Label = gd.Label;
                    groupsUpdated++;
                }
                continue;
            }

            var group = new CustomComponentGroup
            {
                ProductId = productId,
                GroupKey = gd.GroupKey,
                Label = gd.Label,
                SelectionType = gd.SelectionType,
                IsRequired = gd.IsRequired,
                SortOrder = gd.SortOrder
            };
            db.CustomComponentGroups.Add(group);
            groupMap[(productId, gd.GroupKey)] = group;
            groupsAdded++;
        }

        if (groupsAdded > 0 || groupsUpdated > 0)
        {
            await db.SaveChangesAsync(ct);
        }

        var existingComponents = (await db.CustomComponents.ToListAsync(ct))
            .ToDictionary(c => c.Code, StringComparer.OrdinalIgnoreCase);

        var compDefs = new (
            string ProductSlug,
            string GroupKey,
            string Code,
            string Name,
            long PriceDelta,
            int StockQty,
            string SwatchHex,
            string PbrMaterialJson,
            string? SoundProfile,
            string? CompatibilityRulesJson)[]
        {
            // K-75 Case Finish
            ("gearvn-k75-pro", "caseFinish", "case-obsidian", "Obsidian CNC Đen Nhám", 0L, 18, "#232429", """{"metalness":0.85,"roughness":0.34,"weightHex":"#D84A2E"}""", null, null),
            ("gearvn-k75-pro", "caseFinish", "case-titanium", "Raw Titanium Thổi Hạt", 450_000L, 10, "#B4B4AD", """{"metalness":0.94,"roughness":0.24,"weightHex":"#C89B6E"}""", null, null),
            ("gearvn-k75-pro", "caseFinish", "case-ewhite", "Alabaster E-White Sứ", 250_000L, 9, "#EAE5DC", """{"metalness":0.12,"roughness":0.42,"weightHex":"#22242A"}""", null, null),
            ("gearvn-k75-pro", "caseFinish", "case-cobalt", "Cobalt Nocturne Anodized", 300_000L, 7, "#283B52", """{"metalness":0.86,"roughness":0.28,"weightHex":"#5C8EC2"}""", null, null),
            ("gearvn-k75-pro", "caseFinish", "case-pc", "Polycarbonate Bán Trong Suốt", 350_000L, 5, "#8FA2B2", """{"metalness":0.08,"roughness":0.18,"opacity":0.72,"weightHex":"#D84A2E"}""", null, """{"recommendedPlates":["plate-pc","plate-fr4"]}"""),

            // K-75 Plate
            ("gearvn-k75-pro", "plate", "plate-fr4", "FR4 Đen Viền Vàng (Cân bằng)", 0L, 25, "#1B1C20", """{"metalness":0.20,"roughness":0.55}""", "balanced", null),
            ("gearvn-k75-pro", "plate", "plate-pc", "Polycarbonate (Âm trầm Thock)", 150_000L, 19, "#C6CED6", """{"metalness":0.05,"roughness":0.25}""", "thock", null),
            ("gearvn-k75-pro", "plate", "plate-brass", "Đồng Thau Phay CNC (Đanh Clack)", 390_000L, 11, "#C89B54", """{"metalness":0.92,"roughness":0.22}""", "clack", """{"incompatibleWith":["case-pc"]}"""),

            // K-75 Switch
            ("gearvn-k75-pro", "switchType", "sw-oilking", "Gateron Oil King (Linear · Âm Thock)", 650_000L, 24, "#18181B", """{"stemHex":"#232328"}""", "thock", null),
            ("gearvn-k75-pro", "switchType", "sw-panda", "Holy Panda V2 (Tactile · Đanh Rõ)", 720_000L, 16, "#EDE7DD", """{"stemHex":"#EA5A3D"}""", "clack", null),
            ("gearvn-k75-pro", "switchType", "sw-cream", "KTT Strawberry V2 (Linear · Creamy)", 490_000L, 30, "#F4C2C2", """{"stemHex":"#D84A2E"}""", "creamy", null),
            ("gearvn-k75-pro", "switchType", "sw-silent", "Gazzew Boba U4 (Silent · Văn phòng)", 790_000L, 14, "#E3DFD8", """{"stemHex":"#7C9A82"}""", "silent", null),

            // K-75 Keycaps
            ("gearvn-k75-pro", "keycapAlpha", "kc-a-chalk", "PBT Alabaster Trắng Ấm", 450_000L, 22, "#E7E2D8", """{"material":"PBT Double-shot"}""", null, null),
            ("gearvn-k75-pro", "keycapAlpha", "kc-a-graphite", "PBT Graphite Than Chì", 450_000L, 18, "#2A2C32", """{"material":"PBT Double-shot"}""", null, null),
            ("gearvn-k75-pro", "keycapAlpha", "kc-a-dolch", "GMK Dolch Xám Cổ Điển", 690_000L, 12, "#5D6068", """{"material":"ABS Double-shot"}""", null, null),
            ("gearvn-k75-pro", "keycapAlpha", "kc-a-sage", "PBT Sage Khoáng Xanh", 550_000L, 10, "#6E7B71", """{"material":"PBT Dye-sub"}""", null, null),

            ("gearvn-k75-pro", "keycapMod", "kc-m-obsidian", "Obsidian Đen Mờ", 200_000L, 25, "#18191D", """{"material":"PBT"}""", null, null),
            ("gearvn-k75-pro", "keycapMod", "kc-m-slate", "Slate Xám Xi Măng", 200_000L, 20, "#444750", """{"material":"PBT"}""", null, null),
            ("gearvn-k75-pro", "keycapMod", "kc-m-navy", "Cobalt Đêm Sâu", 250_000L, 15, "#1F2F46", """{"material":"PBT"}""", null, null),
            ("gearvn-k75-pro", "keycapMod", "kc-m-chalk", "Trắng Sứ Đồng Bộ", 220_000L, 14, "#DFDBD1", """{"material":"PBT"}""", null, null),

            ("gearvn-k75-pro", "keycapAccent", "kc-ac-vermilion", "Đỏ Chu Sa GEARVN (Esc & Chỉ Viền CNC)", 150_000L, 30, "#D84A2E", """{"material":"PBT"}""", null, null),
            ("gearvn-k75-pro", "keycapAccent", "kc-ac-brass", "Vàng Đồng Cổ Brass", 220_000L, 16, "#C89B6E", """{"material":"CNC Brass Artisan"}""", null, null),
            ("gearvn-k75-pro", "keycapAccent", "kc-ac-cobalt", "Xanh Cobalt Thẫm", 150_000L, 21, "#4D82B8", """{"material":"PBT"}""", null, null),
            ("gearvn-k75-pro", "keycapAccent", "kc-ac-mono", "Đơn Sắc Tối Giản", 0L, 35, "#2A2C32", """{"material":"PBT"}""", null, null),

            ("gearvn-k75-pro", "services", "k75-srv-lube", "Lube Switch + Cân Wire Stab thủ công tại xưởng", 290_000L, 999, "#C89B6E", """{"service":true}""", null, null),
            ("gearvn-k75-pro", "services", "k75-srv-engrave", "Khắc Laser Tên / Ký hiệu lên tạ đồng đáy", 180_000L, 999, "#D84A2E", """{"service":true,"supportsText":true}""", null, null),

            // ARC-01 Titanium
            ("gearvn-arc-01", "metalFinish", "hp-m-obsidian", "Titanium Phủ PVD Ám Khói", 1_000_000L, 8, "#4E4C49", """{"metalness":0.90,"roughness":0.25}""", null, null),
            ("gearvn-arc-01", "metalFinish", "hp-m-raw", "Titanium Thổi Hạt Satin Nguyên Bản", 1_500_000L, 5, "#B8B7B2", """{"metalness":0.94,"roughness":0.23}""", null, null),
            ("gearvn-arc-01", "metalFinish", "hp-m-carbon", "PVD Carbon Đen Tuyệt Đối", 1_200_000L, 6, "#23252A", """{"metalness":0.87,"roughness":0.33}""", null, null),
            ("gearvn-arc-01", "metalFinish", "hp-m-sage", "Anodized Men Ngọc Bắc Âu", 1_600_000L, 4, "#6E7B71", """{"metalness":0.88,"roughness":0.28}""", null, null),

            ("gearvn-arc-01", "waveguideRing", "hp-r-vermilion", "Đỏ Chu Sa Signal Vermilion", 0L, 12, "#D84A2E", """{"ringColor":"#d4522a"}""", null, null),
            ("gearvn-arc-01", "waveguideRing", "hp-r-champagne", "Đồng Thau Champagne", 350_000L, 9, "#C89B6E", """{"ringColor":"#c89662"}""", null, null),
            ("gearvn-arc-01", "waveguideRing", "hp-r-cobalt", "Xanh Cobalt Mastering", 250_000L, 10, "#4D82B8", """{"ringColor":"#3d73ab"}""", null, null),

            ("gearvn-arc-01", "earpadLeather", "hp-e-charcoal", "Da Cừu Than Chì (Âm trung lập)", 0L, 15, "#1A1B1F", """{"leather":"sheepskin"}""", "neutral", null),
            ("gearvn-arc-01", "earpadLeather", "hp-e-espresso", "Da Cừu Nâu Espresso (Âm ấm dày)", 450_000L, 8, "#4A372C", """{"leather":"sheepskin"}""", "warm", null),
            ("gearvn-arc-01", "earpadLeather", "hp-e-stone", "Da Cừu Sắc Đá Alcantara Hybrids", 550_000L, 7, "#48494F", """{"leather":"alcantara-hybrid"}""", "analytical", null),

            ("gearvn-arc-01", "cableKit", "hp-c-std", "Cáp bện OFC 3.5mm + Jack 6.35mm", 0L, 20, "#383A40", """{"connector":"3.5mm+6.35mm"}""", null, null),
            ("gearvn-arc-01", "cableKit", "hp-c-xlr", "Cáp Balanced 4-Pin XLR Mạ Bạc + 4.4mm", 1_690_000L, 10, "#B4B4AE", """{"connector":"4-pin-XLR+4.4mm"}""", null, null),

            ("gearvn-arc-01", "services", "arc-srv-engrave", "Khắc Laser Tên Độc Bản lên gọng Titanium", 490_000L, 999, "#D84A2E", """{"service":true,"supportsText":true}""", null, null),

            // M1 Pro 8K
            ("gearvn-m1-pro", "shellFinish", "ms-s-carbon", "Đen Carbon UV Mờ", 0L, 25, "#1E1F24", """{"metalness":0.25,"roughness":0.45}""", null, null),
            ("gearvn-m1-pro", "shellFinish", "ms-s-chalk", "Trắng Phấn Chống Trơn", 150_000L, 15, "#EAE5DC", """{"metalness":0.08,"roughness":0.38}""", null, null),
            ("gearvn-m1-pro", "shellFinish", "ms-s-titanium", "Hợp Kim Magie Xám Titan", 450_000L, 9, "#8B8D92", """{"metalness":0.78,"roughness":0.28}""", null, null),
            ("gearvn-m1-pro", "shellFinish", "ms-s-vermilion", "Đỏ Chu Sa Esports Edition", 250_000L, 11, "#B83C24", """{"metalness":0.20,"roughness":0.36}""", null, null),

            ("gearvn-m1-pro", "scrollWheel", "ms-w-vermilion", "Nhôm Đỏ Chu Sa", 100_000L, 22, "#D84A2E", """{"material":"CNC Aluminum"}""", null, null),
            ("gearvn-m1-pro", "scrollWheel", "ms-w-gold", "Đồng Champagne TTC Gold", 150_000L, 14, "#C89B6E", """{"encoder":"TTC Gold"}""", null, null),
            ("gearvn-m1-pro", "scrollWheel", "ms-w-cobalt", "Xanh Cobalt Đêm", 100_000L, 18, "#4D82B8", """{"material":"CNC Aluminum"}""", null, null),

            ("gearvn-m1-pro", "sideButtons", "ms-b-dark", "Đen Mờ Đồng Bộ", 0L, 30, "#141518", """{"switch":"Omron Optical"}""", null, null),
            ("gearvn-m1-pro", "sideButtons", "ms-b-accent", "Phối Màu Tương Phản", 90_000L, 20, "#D84A2E", """{"switch":"Omron Optical"}""", null, null),
            ("gearvn-m1-pro", "sideButtons", "ms-b-silver", "Bạc Phay Xước", 120_000L, 15, "#C2C4C8", """{"switch":"Omron Optical"}""", null, null),

            ("gearvn-m1-pro", "gripFeet", "ms-f-ptfe", "Feet PTFE Nguyên Chất + 1K Dongle", 0L, 40, "#EFECE6", """{"pollingRate":1000}""", null, null),
            ("gearvn-m1-pro", "gripFeet", "ms-f-8k", "Combo Receiver 8000Hz + Grip Tape", 390_000L, 17, "#D84A2E", """{"pollingRate":8000}""", null, null),
            ("gearvn-m1-pro", "gripFeet", "ms-f-glass", "Feet Kính Aluminosilicate + 8K Dongle", 590_000L, 10, "#4D82B8", """{"pollingRate":8000,"feet":"glass"}""", null, null),

            ("gearvn-m1-pro", "services", "m1-srv-engrave", "Khắc Nickname In-game trên lưng chuột", 150_000L, 999, "#D84A2E", """{"service":true,"supportsText":true}""", null, null),

            // K-65 Hall Effect (65% Layout)
            ("gearvn-k65-he", "caseFinish", "k65-case-stealth", "Stealth Carbon Đen Nhám", 0L, 18, "#1A1B1F", """{"metalness":0.84,"roughness":0.30,"underglowHex":"#EA5A3D"}""", null, null),
            ("gearvn-k65-he", "caseFinish", "k65-case-frost", "Frost Titanium Bạc Xước", 200_000L, 10, "#9EA2A8", """{"metalness":0.90,"roughness":0.26,"underglowHex":"#4D82B8"}""", null, null),
            ("gearvn-k65-he", "caseFinish", "k65-case-vermilion", "Signal Vermilion Esports", 350_000L, 6, "#8C2819", """{"metalness":0.82,"roughness":0.28,"underglowHex":"#EA5A3D"}""", null, null),

            ("gearvn-k65-he", "plate", "k65-plate-alu", "Nhôm Anodized CNC (Mặc định Top-Mount)", 0L, 24, "#26282E", """{"metalness":0.86,"roughness":0.28}""", "clack", null),
            ("gearvn-k65-he", "plate", "k65-plate-cf", "Carbon Fiber 1.5mm Siêu Cứng 8K", 290_000L, 15, "#141518", """{"metalness":0.35,"roughness":0.38}""", "clack", null),
            ("gearvn-k65-he", "plate", "k65-plate-fr4", "FR4 Vàng Đen Giảm Chấn", 180_000L, 19, "#1E2024", """{"metalness":0.22,"roughness":0.52}""", "creamy", null),

            ("gearvn-k65-he", "switchType", "k65-sw-jade", "Gateron Magnetic Jade Pro (0.1mm Rapid Trigger)", 0L, 26, "#7DA88B", """{"stemHex":"#5D9C76"}""", "clack", null),
            ("gearvn-k65-he", "switchType", "k65-sw-lekker", "Lekker L45 Tuyến Tính Siêu Nhẹ", 190_000L, 20, "#D84A2E", """{"stemHex":"#EA5A3D"}""", "creamy", null),
            ("gearvn-k65-he", "switchType", "k65-sw-amber", "Raptor HE Hall Effect Đậm Âm", 250_000L, 14, "#C89B6E", """{"stemHex":"#C89B6E"}""", "thock", null),

            ("gearvn-k65-he", "keycapAlpha", "k65-kc-carbon", "PBT Smoked Carbon Đen Khói", 0L, 25, "#25272D", """{"material":"PBT Double-shot"}""", null, null),
            ("gearvn-k65-he", "keycapAlpha", "k65-kc-chalk", "PBT Chalk Xám Trắng Tương Phản", 220_000L, 17, "#DEDAD0", """{"material":"PBT Double-shot"}""", null, null),
            ("gearvn-k65-he", "keycapAlpha", "k65-kc-cobalt", "PBT Cobalt Esports", 260_000L, 12, "#2C4363", """{"material":"PBT Double-shot"}""", null, null),

            ("gearvn-k65-he", "keycapAccent", "k65-ac-stealth", "Đơn Sắc Stealth + Chỉ Đồng CNC", 0L, 35, "#25272D", """{"material":"PBT Monochrome","stripeHex":"#D08D5B"}""", null, null),
            ("gearvn-k65-he", "keycapAccent", "k65-ac-vermilion", "Đỏ Chu Sa Signal Vermilion", 0L, 30, "#EA5A3D", """{"material":"PBT Accent"}""", null, null),
            ("gearvn-k65-he", "keycapAccent", "k65-ac-cobalt", "Xanh Cobalt Ice", 90_000L, 20, "#4D82B8", """{"material":"PBT Accent"}""", null, null),
            ("gearvn-k65-he", "keycapAccent", "k65-ac-gold", "Vàng Champagne CNC", 180_000L, 11, "#C89B6E", """{"material":"CNC Aluminum Artisan"}""", null, null),

            ("gearvn-k65-he", "services", "k65-srv-calib", "Cân chỉnh Deadzone 0.1mm + Lube Stabilizer", 190_000L, 999, "#C89B6E", """{"service":true}""", null, null),
            ("gearvn-k65-he", "services", "k65-srv-engrave", "Khắc Laser Tên Tuyển Thủ mặt đáy", 180_000L, 999, "#D84A2E", """{"service":true,"supportsText":true}""", null, null)
        };

        var componentsAdded = 0;
        var componentsUpdated = 0;
        foreach (var cd in compDefs)
        {
            if (existingComponents.TryGetValue(cd.Code, out var existingComp))
            {
                if (existingComp.Name != cd.Name)
                {
                    existingComp.Name = cd.Name;
                    componentsUpdated++;
                }
                continue;
            }

            var productId = productsBySlug[cd.ProductSlug].Id;
            var group = groupMap[(productId, cd.GroupKey)];

            var createdComp = new CustomComponent
            {
                GroupId = group.Id,
                Code = cd.Code,
                Name = cd.Name,
                PriceDelta = cd.PriceDelta,
                StockQty = cd.StockQty,
                SwatchHex = cd.SwatchHex,
                PbrMaterialJson = cd.PbrMaterialJson,
                SoundProfile = cd.SoundProfile,
                CompatibilityRulesJson = cd.CompatibilityRulesJson,
                IsActive = true
            };
            db.CustomComponents.Add(createdComp);
            existingComponents[cd.Code] = createdComp;
            componentsAdded++;
        }

        if (componentsAdded > 0 || componentsUpdated > 0)
        {
            await db.SaveChangesAsync(ct);
        }

        logger.LogInformation(
            "Seed Customizer: +{Groups} groups (total {TotalG}), +{Components} components (total {TotalC})",
            groupsAdded,
            groupMap.Count,
            componentsAdded,
            await db.CustomComponents.CountAsync(ct));
    }

    private static async Task SeedVouchersAsync(AppDbContext db, ILogger logger, CancellationToken ct)
    {
        var existingCodes = new HashSet<string>(
            await db.Vouchers.Select(v => v.Code).ToListAsync(ct),
            StringComparer.OrdinalIgnoreCase);

        var validFrom = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc);
        var validTo = new DateTime(2027, 12, 31, 23, 59, 59, DateTimeKind.Utc);

        var seedVouchers = new[]
        {
            new Voucher
            {
                Code = "GEARVN10",
                DiscountType = "PERCENT",
                DiscountValue = 10,
                MinOrderValue = 500_000L,
                MaxDiscount = 1_500_000L,
                UsageLimit = 500,
                UsedCount = 0,
                ValidFrom = validFrom,
                ValidTo = validTo,
                IsActive = true
            },
            new Voucher
            {
                Code = "CHAOHE300",
                DiscountType = "FIXED",
                DiscountValue = 300_000L,
                MinOrderValue = 1_500_000L,
                MaxDiscount = null,
                UsageLimit = 300,
                UsedCount = 0,
                ValidFrom = validFrom,
                ValidTo = validTo,
                IsActive = true
            }
        };

        var added = 0;
        foreach (var v in seedVouchers)
        {
            if (existingCodes.Contains(v.Code))
            {
                continue;
            }

            db.Vouchers.Add(v);
            added++;
        }

        if (added > 0)
        {
            await db.SaveChangesAsync(ct);
        }

        logger.LogInformation("Seed Vouchers: +{Added} (total {Total})", added, await db.Vouchers.CountAsync(ct));
    }

    private static async Task<Dictionary<string, Showroom>> SeedShowroomsAsync(
        AppDbContext db,
        ILogger logger,
        CancellationToken ct)
    {
        var existing = await db.Showrooms.ToListAsync(ct);
        var bySlug = existing.ToDictionary(s => s.Slug, StringComparer.OrdinalIgnoreCase);

        var seedShowrooms = new[]
        {
            new Showroom
            {
                Slug = "gearvn-atelier-hcm-q1",
                Name = "GEARVN Atelier TP.HCM (Quận 1)",
                Address = "142 Nguyễn Thị Minh Khai, P. Võ Thị Sáu, Quận 1, TP.HCM",
                City = "TP.HCM",
                OpenTime = new TimeOnly(9, 30),
                CloseTime = new TimeOnly(21, 0),
                SlotDurationMin = 90,
                IsActive = true
            },
            new Showroom
            {
                Slug = "gearvn-atelier-hn-hk",
                Name = "GEARVN Atelier Hà Nội (Hoàn Kiếm)",
                Address = "28 Lý Thường Kiệt, Quận Hoàn Kiếm, Hà Nội",
                City = "Hà Nội",
                OpenTime = new TimeOnly(9, 30),
                CloseTime = new TimeOnly(21, 0),
                SlotDurationMin = 90,
                IsActive = true
            }
        };

        var added = 0;
        foreach (var sr in seedShowrooms)
        {
            if (bySlug.ContainsKey(sr.Slug))
            {
                continue;
            }

            db.Showrooms.Add(sr);
            bySlug[sr.Slug] = sr;
            added++;
        }

        if (added > 0)
        {
            await db.SaveChangesAsync(ct);
        }

        logger.LogInformation("Seed Showrooms: +{Added} (total {Total})", added, bySlug.Count);
        return bySlug;
    }

    private static async Task SeedExperienceStationsAsync(
        AppDbContext db,
        Dictionary<string, Showroom> showroomsBySlug,
        ILogger logger,
        CancellationToken ct)
    {
        var existing = await db.ExperienceStations
            .Select(s => new { s.ShowroomId, s.Name })
            .ToListAsync(ct);
        var stationSet = new HashSet<(Guid ShowroomId, string Name)>(
            existing.Select(s => (s.ShowroomId, s.Name)));

        var stationDefs = new (string ShowroomSlug, string Name, string StationType, int MaxConcurrentGuests)[]
        {
            ("gearvn-atelier-hcm-q1", "Keyboard & Switch Lab", "KEYBOARD_LAB", 3),
            ("gearvn-atelier-hcm-q1", "FPS Mouse Arena", "MOUSE_ARENA", 2),
            ("gearvn-atelier-hcm-q1", "Acoustic Listening Room", "ACOUSTIC_ROOM", 2),

            ("gearvn-atelier-hn-hk", "Keyboard & Switch Lab", "KEYBOARD_LAB", 3),
            ("gearvn-atelier-hn-hk", "FPS Mouse Arena", "MOUSE_ARENA", 2),
            ("gearvn-atelier-hn-hk", "Acoustic Listening Room", "ACOUSTIC_ROOM", 1)
        };

        var added = 0;
        foreach (var sd in stationDefs)
        {
            var showroomId = showroomsBySlug[sd.ShowroomSlug].Id;
            if (stationSet.Contains((showroomId, sd.Name)))
            {
                continue;
            }

            db.ExperienceStations.Add(new ExperienceStation
            {
                ShowroomId = showroomId,
                Name = sd.Name,
                StationType = sd.StationType,
                MaxConcurrentGuests = sd.MaxConcurrentGuests,
                IsActive = true
            });
            added++;
        }

        if (added > 0)
        {
            await db.SaveChangesAsync(ct);
        }

        logger.LogInformation("Seed ExperienceStations: +{Added} (total {Total})", added, await db.ExperienceStations.CountAsync(ct));
    }
}
