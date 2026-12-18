using Gearvn.Core.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Gearvn.Infrastructure.Data.Configurations;

public class CategoryConfiguration : IEntityTypeConfiguration<Category>
{
    public void Configure(EntityTypeBuilder<Category> builder)
    {
        builder.ToTable("Categories");
        builder.HasKey(c => c.Id);

        builder.Property(c => c.Name).IsRequired().HasMaxLength(120);
        builder.Property(c => c.Slug).IsRequired().HasMaxLength(120);
        builder.Property(c => c.Description).HasMaxLength(500);
        builder.Property(c => c.SpecSchemaJson).HasColumnType("nvarchar(max)");

        builder.HasIndex(c => c.Slug).IsUnique();

        builder.HasOne(c => c.Parent)
            .WithMany(c => c.Children)
            .HasForeignKey(c => c.ParentId)
            .OnDelete(DeleteBehavior.NoAction);
    }
}

public class ProductConfiguration : IEntityTypeConfiguration<Product>
{
    public void Configure(EntityTypeBuilder<Product> builder)
    {
        builder.ToTable("Products", t =>
            t.HasCheckConstraint("CK_Products_BasePrice", "[BasePrice] >= 0"));
        builder.HasKey(p => p.Id);

        builder.Property(p => p.Name).IsRequired().HasMaxLength(200);
        builder.Property(p => p.Slug).IsRequired().HasMaxLength(150);
        builder.Property(p => p.Brand).IsRequired().HasMaxLength(100);
        builder.Property(p => p.BasePrice).HasColumnType("bigint");
        builder.Property(p => p.ShortDesc).HasMaxLength(500);
        builder.Property(p => p.DescriptionMd).HasColumnType("nvarchar(max)");
        builder.Property(p => p.SpecsJson).HasColumnType("nvarchar(max)");

        builder.Property(p => p.SpecLayout)
            .HasColumnType("nvarchar(50)")
            .HasComputedColumnSql("CAST(JSON_VALUE([SpecsJson], '$.layout') AS NVARCHAR(50))", stored: false);

        builder.Property(p => p.SpecSwitchType)
            .HasColumnType("nvarchar(50)")
            .HasComputedColumnSql("CAST(JSON_VALUE([SpecsJson], '$.switchType') AS NVARCHAR(50))", stored: false);

        builder.Property(p => p.SpecWeightG)
            .HasColumnType("int")
            .HasComputedColumnSql("TRY_CAST(JSON_VALUE([SpecsJson], '$.weightG') AS INT)", stored: false);

        builder.Property(p => p.Model3DType).IsRequired().HasMaxLength(30);
        builder.Property(p => p.Model3DUrl).HasMaxLength(500);
        builder.Property(p => p.Status).IsRequired().HasMaxLength(20);
        builder.Property(p => p.SearchNormalized).HasMaxLength(1000);

        builder.HasIndex(p => p.Slug).IsUnique();
        builder.HasIndex(p => p.SpecLayout);
        builder.HasIndex(p => p.SpecSwitchType);
        builder.HasIndex(p => p.SpecWeightG);
        builder.HasIndex(p => p.BasePrice);
        builder.HasIndex(p => p.CategoryId);
        builder.HasIndex(p => p.Status);

        builder.HasOne(p => p.Category)
            .WithMany(c => c.Products)
            .HasForeignKey(p => p.CategoryId)
            .OnDelete(DeleteBehavior.NoAction);
    }
}

public class ProductVariantConfiguration : IEntityTypeConfiguration<ProductVariant>
{
    public void Configure(EntityTypeBuilder<ProductVariant> builder)
    {
        builder.ToTable("ProductVariants", t =>
        {
            t.HasCheckConstraint("CK_ProductVariants_StockQty", "[StockQty] >= 0");
            t.HasCheckConstraint("CK_ProductVariants_PriceOverride", "[PriceOverride] IS NULL OR [PriceOverride] >= 0");
        });
        builder.HasKey(v => v.Id);

        builder.Property(v => v.Sku).IsRequired().HasMaxLength(64);
        builder.Property(v => v.VariantCode).IsRequired().HasMaxLength(64);
        builder.Property(v => v.Name).IsRequired().HasMaxLength(150);
        builder.Property(v => v.SwatchPrimary).HasMaxLength(20);
        builder.Property(v => v.SwatchAccent).HasMaxLength(20);
        builder.Property(v => v.PbrConfigJson).HasColumnType("nvarchar(max)");
        builder.Property(v => v.PriceOverride).HasColumnType("bigint");

        builder.HasIndex(v => v.Sku).IsUnique();

        builder.HasOne(v => v.Product)
            .WithMany(p => p.Variants)
            .HasForeignKey(v => v.ProductId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}

public class ProductImageConfiguration : IEntityTypeConfiguration<ProductImage>
{
    public void Configure(EntityTypeBuilder<ProductImage> builder)
    {
        builder.ToTable("ProductImages");
        builder.HasKey(i => i.Id);

        builder.Property(i => i.Url).IsRequired().HasMaxLength(500);
        builder.Property(i => i.AltText).HasMaxLength(255);

        builder.HasOne(i => i.Product)
            .WithMany(p => p.Images)
            .HasForeignKey(i => i.ProductId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasOne(i => i.Variant)
            .WithMany(v => v.Images)
            .HasForeignKey(i => i.VariantId)
            .OnDelete(DeleteBehavior.NoAction);
    }
}

public class ReviewConfiguration : IEntityTypeConfiguration<Review>
{
    public void Configure(EntityTypeBuilder<Review> builder)
    {
        builder.ToTable("Reviews", t =>
            t.HasCheckConstraint("CK_Reviews_Rating", "[Rating] >= 1 AND [Rating] <= 5"));
        builder.HasKey(r => r.Id);

        builder.HasIndex(r => new { r.ProductId, r.UserId }).IsUnique();

        builder.Property(r => r.Comment).HasMaxLength(2000);
        builder.Property(r => r.Status).IsRequired().HasMaxLength(20).HasDefaultValue("APPROVED");

        builder.HasOne(r => r.Product)
            .WithMany(p => p.Reviews)
            .HasForeignKey(r => r.ProductId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasOne(r => r.User)
            .WithMany(u => u.Reviews)
            .HasForeignKey(r => r.UserId)
            .OnDelete(DeleteBehavior.NoAction);
    }
}

public class WishlistItemConfiguration : IEntityTypeConfiguration<WishlistItem>
{
    public void Configure(EntityTypeBuilder<WishlistItem> builder)
    {
        builder.ToTable("WishlistItems");
        builder.HasKey(w => w.Id);

        builder.HasIndex(w => new { w.UserId, w.ProductId }).IsUnique();

        builder.HasOne(w => w.User)
            .WithMany()
            .HasForeignKey(w => w.UserId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasOne(w => w.Product)
            .WithMany()
            .HasForeignKey(w => w.ProductId)
            .OnDelete(DeleteBehavior.NoAction);

        builder.HasOne(w => w.Variant)
            .WithMany()
            .HasForeignKey(w => w.VariantId)
            .OnDelete(DeleteBehavior.NoAction);
    }
}

public class BackInStockSubscriptionConfiguration : IEntityTypeConfiguration<BackInStockSubscription>
{
    public void Configure(EntityTypeBuilder<BackInStockSubscription> builder)
    {
        builder.ToTable("BackInStockSubscriptions");
        builder.HasKey(b => b.Id);

        builder.Property(b => b.Email).IsRequired().HasMaxLength(255);
        builder.HasIndex(b => new { b.VariantId, b.Email }).IsUnique();
        builder.HasIndex(b => new { b.VariantId, b.IsNotified });

        builder.HasOne(b => b.Product)
            .WithMany()
            .HasForeignKey(b => b.ProductId)
            .OnDelete(DeleteBehavior.NoAction);

        builder.HasOne(b => b.Variant)
            .WithMany()
            .HasForeignKey(b => b.VariantId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}
