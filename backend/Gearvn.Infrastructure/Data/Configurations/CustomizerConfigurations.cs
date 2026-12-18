using Gearvn.Core.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Gearvn.Infrastructure.Data.Configurations;

public class CustomComponentGroupConfiguration : IEntityTypeConfiguration<CustomComponentGroup>
{
    public void Configure(EntityTypeBuilder<CustomComponentGroup> builder)
    {
        builder.ToTable("CustomComponentGroups");
        builder.HasKey(g => g.Id);

        builder.Property(g => g.GroupKey).IsRequired().HasMaxLength(64);
        builder.Property(g => g.Label).IsRequired().HasMaxLength(150);
        builder.Property(g => g.SelectionType).IsRequired().HasMaxLength(20);

        builder.HasIndex(g => new { g.ProductId, g.GroupKey }).IsUnique();

        builder.HasOne(g => g.Product)
            .WithMany(p => p.CustomComponentGroups)
            .HasForeignKey(g => g.ProductId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}

public class CustomComponentConfiguration : IEntityTypeConfiguration<CustomComponent>
{
    public void Configure(EntityTypeBuilder<CustomComponent> builder)
    {
        builder.ToTable("CustomComponents", t =>
            t.HasCheckConstraint("CK_CustomComponents_StockQty", "[StockQty] >= 0"));
        builder.HasKey(c => c.Id);

        builder.Property(c => c.Code).IsRequired().HasMaxLength(64);
        builder.Property(c => c.Name).IsRequired().HasMaxLength(150);
        builder.Property(c => c.PriceDelta).HasColumnType("bigint");
        builder.Property(c => c.SwatchHex).HasMaxLength(20);
        builder.Property(c => c.PbrMaterialJson).HasColumnType("nvarchar(max)");
        builder.Property(c => c.SoundProfile).HasMaxLength(50);
        builder.Property(c => c.CompatibilityRulesJson).HasColumnType("nvarchar(max)");

        builder.HasIndex(c => c.Code).IsUnique();

        builder.HasOne(c => c.Group)
            .WithMany(g => g.Components)
            .HasForeignKey(c => c.GroupId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}

public class SavedConfigurationEntityConfiguration : IEntityTypeConfiguration<SavedConfiguration>
{
    public void Configure(EntityTypeBuilder<SavedConfiguration> builder)
    {
        builder.ToTable("SavedConfigurations", t =>
            t.HasCheckConstraint("CK_SavedConfigurations_ComputedPrice", "[ComputedPrice] >= 0"));
        builder.HasKey(s => s.Id);

        builder.Property(s => s.ShareCode).IsRequired().HasMaxLength(32);
        builder.Property(s => s.SelectedComponentsJson).IsRequired().HasColumnType("nvarchar(max)");
        builder.Property(s => s.EngravingText).HasMaxLength(100);
        builder.Property(s => s.ComputedPrice).HasColumnType("bigint");
        builder.Property(s => s.PreviewImageUrl).HasMaxLength(500);

        builder.HasIndex(s => s.ShareCode).IsUnique();

        builder.HasOne(s => s.User)
            .WithMany(u => u.SavedConfigurations)
            .HasForeignKey(s => s.UserId)
            .OnDelete(DeleteBehavior.NoAction);

        builder.HasOne(s => s.Product)
            .WithMany(p => p.SavedConfigurations)
            .HasForeignKey(s => s.ProductId)
            .OnDelete(DeleteBehavior.NoAction);
    }
}
