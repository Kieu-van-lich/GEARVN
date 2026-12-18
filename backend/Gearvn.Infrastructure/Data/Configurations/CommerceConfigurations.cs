using Gearvn.Core.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Gearvn.Infrastructure.Data.Configurations;

public class CartConfiguration : IEntityTypeConfiguration<Cart>
{
    public void Configure(EntityTypeBuilder<Cart> builder)
    {
        builder.ToTable("Carts");
        builder.HasKey(c => c.Id);

        builder.Property(c => c.SessionToken).HasMaxLength(128);

        builder.HasIndex(c => c.UserId)
            .IsUnique()
            .HasFilter("[UserId] IS NOT NULL");

        builder.HasIndex(c => c.SessionToken);

        builder.HasOne(c => c.User)
            .WithMany(u => u.Carts)
            .HasForeignKey(c => c.UserId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}

public class CartItemConfiguration : IEntityTypeConfiguration<CartItem>
{
    public void Configure(EntityTypeBuilder<CartItem> builder)
    {
        builder.ToTable("CartItems", t =>
        {
            t.HasCheckConstraint("CK_CartItems_Quantity", "[Quantity] > 0");
            t.HasCheckConstraint("CK_CartItems_VariantOrCustom", "NOT ([VariantId] IS NOT NULL AND [SavedConfigId] IS NOT NULL)");
        });
        builder.HasKey(i => i.Id);

        builder.Property(i => i.CustomSnapshotJson).HasColumnType("nvarchar(max)");

        builder.HasOne(i => i.Cart)
            .WithMany(c => c.Items)
            .HasForeignKey(i => i.CartId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasOne(i => i.Product)
            .WithMany(p => p.CartItems)
            .HasForeignKey(i => i.ProductId)
            .OnDelete(DeleteBehavior.NoAction);

        builder.HasOne(i => i.Variant)
            .WithMany(v => v.CartItems)
            .HasForeignKey(i => i.VariantId)
            .OnDelete(DeleteBehavior.NoAction);

        builder.HasOne(i => i.SavedConfig)
            .WithMany(s => s.CartItems)
            .HasForeignKey(i => i.SavedConfigId)
            .OnDelete(DeleteBehavior.NoAction);
    }
}

public class VoucherConfiguration : IEntityTypeConfiguration<Voucher>
{
    public void Configure(EntityTypeBuilder<Voucher> builder)
    {
        builder.ToTable("Vouchers", t =>
        {
            t.HasCheckConstraint("CK_Vouchers_Values", "[DiscountValue] > 0 AND [MinOrderValue] >= 0 AND [UsedCount] >= 0");
        });
        builder.HasKey(v => v.Id);

        builder.Property(v => v.Code).IsRequired().HasMaxLength(50);
        builder.Property(v => v.DiscountType).IsRequired().HasMaxLength(20);
        builder.Property(v => v.DiscountValue).HasColumnType("bigint");
        builder.Property(v => v.MinOrderValue).HasColumnType("bigint");
        builder.Property(v => v.MaxDiscount).HasColumnType("bigint");
        builder.Property(v => v.Description).HasMaxLength(300);
        builder.Property(v => v.ApplicableCategorySlugsJson).HasColumnType("nvarchar(max)");
        builder.Property(v => v.ApplicableProductSlugsJson).HasColumnType("nvarchar(max)");
        builder.Property(v => v.ApplicableBrandsJson).HasColumnType("nvarchar(max)");

        builder.HasIndex(v => v.Code).IsUnique();
    }
}

public class VoucherUsageConfiguration : IEntityTypeConfiguration<VoucherUsage>
{
    public void Configure(EntityTypeBuilder<VoucherUsage> builder)
    {
        builder.ToTable("VoucherUsages");
        builder.HasKey(u => u.Id);

        builder.Property(u => u.GuestEmail).HasMaxLength(255);
        builder.Property(u => u.DiscountAmount).HasColumnType("bigint");

        builder.HasIndex(u => new { u.VoucherId, u.OrderId }).IsUnique();
        builder.HasIndex(u => new { u.VoucherId, u.UserId });

        builder.HasOne(u => u.Voucher)
            .WithMany(v => v.Usages)
            .HasForeignKey(u => u.VoucherId)
            .OnDelete(DeleteBehavior.NoAction);

        builder.HasOne(u => u.Order)
            .WithMany()
            .HasForeignKey(u => u.OrderId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}

public class OrderConfiguration : IEntityTypeConfiguration<Order>
{
    public void Configure(EntityTypeBuilder<Order> builder)
    {
        builder.ToTable("Orders", t =>
        {
            t.HasCheckConstraint("CK_Orders_Amounts", "[Subtotal] >= 0 AND [DiscountAmount] >= 0 AND [ShippingFee] >= 0 AND [TotalAmount] >= 0");
        });
        builder.HasKey(o => o.Id);

        builder.Property(o => o.OrderCode).IsRequired().HasMaxLength(32);
        builder.Property(o => o.GuestEmail).HasMaxLength(255);
        builder.Property(o => o.ShippingAddressJson).IsRequired().HasColumnType("nvarchar(max)");
        builder.Property(o => o.Subtotal).HasColumnType("bigint");
        builder.Property(o => o.DiscountAmount).HasColumnType("bigint");
        builder.Property(o => o.ShippingFee).HasColumnType("bigint");
        builder.Property(o => o.TotalAmount).HasColumnType("bigint");
        builder.Property(o => o.PaymentMethod).IsRequired().HasMaxLength(30);
        builder.Property(o => o.PaymentStatus).IsRequired().HasMaxLength(20);
        builder.Property(o => o.SepayTransactionId).HasMaxLength(100);
        builder.Property(o => o.OrderStatus).IsRequired().HasMaxLength(30);
        builder.Property(o => o.Note).HasMaxLength(500);

        builder.HasIndex(o => o.OrderCode).IsUnique();
        builder.HasIndex(o => o.SepayTransactionId)
            .IsUnique()
            .HasFilter("[SepayTransactionId] IS NOT NULL");

        builder.HasOne(o => o.User)
            .WithMany(u => u.Orders)
            .HasForeignKey(o => o.UserId)
            .OnDelete(DeleteBehavior.NoAction);

        builder.HasOne(o => o.Voucher)
            .WithMany(v => v.Orders)
            .HasForeignKey(o => o.VoucherId)
            .OnDelete(DeleteBehavior.NoAction);
    }
}

public class PaymentTransactionConfiguration : IEntityTypeConfiguration<PaymentTransaction>
{
    public void Configure(EntityTypeBuilder<PaymentTransaction> builder)
    {
        builder.ToTable("PaymentTransactions");
        builder.HasKey(t => t.Id);

        builder.Property(t => t.Gateway).IsRequired().HasMaxLength(30);
        builder.Property(t => t.ExternalTxId).IsRequired().HasMaxLength(100);
        builder.Property(t => t.TransferAmount).HasColumnType("bigint");
        builder.Property(t => t.Content).HasMaxLength(500);
        builder.Property(t => t.ReferenceCode).HasMaxLength(100);
        builder.Property(t => t.RawPayloadJson).HasColumnType("nvarchar(max)");

        builder.HasIndex(t => t.ExternalTxId).IsUnique();

        builder.HasOne(t => t.Order)
            .WithMany(o => o.PaymentTransactions)
            .HasForeignKey(t => t.OrderId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}

public class OrderItemConfiguration : IEntityTypeConfiguration<OrderItem>
{
    public void Configure(EntityTypeBuilder<OrderItem> builder)
    {
        builder.ToTable("OrderItems", t =>
        {
            t.HasCheckConstraint("CK_OrderItems_Quantity_Price", "[Quantity] > 0 AND [UnitPriceSnapshot] >= 0");
        });
        builder.HasKey(i => i.Id);

        builder.Property(i => i.ItemType).IsRequired().HasMaxLength(20);
        builder.Property(i => i.ProductNameSnapshot).IsRequired().HasMaxLength(200);
        builder.Property(i => i.SkuOrBuildCode).IsRequired().HasMaxLength(64);
        builder.Property(i => i.ConfigSnapshotJson).HasColumnType("nvarchar(max)");
        builder.Property(i => i.PreviewImageUrl).HasMaxLength(500);
        builder.Property(i => i.UnitPriceSnapshot).HasColumnType("bigint");

        builder.HasOne(i => i.Order)
            .WithMany(o => o.Items)
            .HasForeignKey(i => i.OrderId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasOne(i => i.Product)
            .WithMany(p => p.OrderItems)
            .HasForeignKey(i => i.ProductId)
            .OnDelete(DeleteBehavior.NoAction);
    }
}

public class OrderStatusHistoryConfiguration : IEntityTypeConfiguration<OrderStatusHistory>
{
    public void Configure(EntityTypeBuilder<OrderStatusHistory> builder)
    {
        builder.ToTable("OrderStatusHistories");
        builder.HasKey(h => h.Id);

        builder.Property(h => h.FromStatus).HasMaxLength(30);
        builder.Property(h => h.ToStatus).IsRequired().HasMaxLength(30);
        builder.Property(h => h.ChangedBy).HasMaxLength(150);
        builder.Property(h => h.Note).HasMaxLength(500);

        builder.HasOne(h => h.Order)
            .WithMany(o => o.StatusHistories)
            .HasForeignKey(h => h.OrderId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}

public class OrderIdempotencyRecordConfiguration : IEntityTypeConfiguration<OrderIdempotencyRecord>
{
    public void Configure(EntityTypeBuilder<OrderIdempotencyRecord> builder)
    {
        builder.ToTable("OrderIdempotencyRecords");
        builder.HasKey(r => r.Id);

        builder.Property(r => r.ScopeKey).IsRequired().HasMaxLength(128);
        builder.Property(r => r.IdempotencyKey).IsRequired().HasMaxLength(128);
        builder.Property(r => r.PayloadHash).IsRequired().HasMaxLength(64);
        builder.Property(r => r.RequestEnvelopeHash).IsRequired().HasMaxLength(64);
        builder.Property(r => r.Status).IsRequired().HasMaxLength(24);
        builder.Property(r => r.OrderCode).HasMaxLength(40);

        builder.HasIndex(r => new { r.ScopeKey, r.IdempotencyKey }).IsUnique();
        builder.HasIndex(r => r.ExpiresAt);
    }
}

public class ReturnWarrantyRequestConfiguration : IEntityTypeConfiguration<ReturnWarrantyRequest>
{
    public void Configure(EntityTypeBuilder<ReturnWarrantyRequest> builder)
    {
        builder.ToTable("ReturnWarrantyRequests");
        builder.HasKey(r => r.Id);

        builder.Property(r => r.RequestType).IsRequired().HasMaxLength(20);
        builder.Property(r => r.Reason).IsRequired().HasMaxLength(1000);
        builder.Property(r => r.Status).IsRequired().HasMaxLength(20);
        builder.Property(r => r.ResolutionNote).HasMaxLength(1000);
        builder.Property(r => r.PolicySnapshotJson).IsRequired().HasColumnType("nvarchar(max)");

        builder.HasIndex(r => new { r.UserId, r.OrderId });
        builder.HasIndex(r => r.Status);

        builder.HasOne(r => r.Order)
            .WithMany()
            .HasForeignKey(r => r.OrderId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasOne(r => r.OrderItem)
            .WithMany()
            .HasForeignKey(r => r.OrderItemId)
            .OnDelete(DeleteBehavior.NoAction);

        builder.HasOne(r => r.User)
            .WithMany()
            .HasForeignKey(r => r.UserId)
            .OnDelete(DeleteBehavior.NoAction);
    }
}
