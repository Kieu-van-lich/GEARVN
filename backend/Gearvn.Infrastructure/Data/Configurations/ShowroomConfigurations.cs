using Gearvn.Core.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Gearvn.Infrastructure.Data.Configurations;

public class ShowroomConfiguration : IEntityTypeConfiguration<Showroom>
{
    public void Configure(EntityTypeBuilder<Showroom> builder)
    {
        builder.ToTable("Showrooms");
        builder.HasKey(s => s.Id);

        builder.Property(s => s.Name).IsRequired().HasMaxLength(150);
        builder.Property(s => s.Slug).IsRequired().HasMaxLength(120);
        builder.Property(s => s.Address).IsRequired().HasMaxLength(300);
        builder.Property(s => s.City).IsRequired().HasMaxLength(80);

        builder.HasIndex(s => s.Slug).IsUnique();
    }
}

public class ExperienceStationConfiguration : IEntityTypeConfiguration<ExperienceStation>
{
    public void Configure(EntityTypeBuilder<ExperienceStation> builder)
    {
        builder.ToTable("ExperienceStations");
        builder.HasKey(s => s.Id);

        builder.Property(s => s.Name).IsRequired().HasMaxLength(150);
        builder.Property(s => s.StationType).IsRequired().HasMaxLength(50);

        builder.HasOne(s => s.Showroom)
            .WithMany(sr => sr.Stations)
            .HasForeignKey(s => s.ShowroomId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}

public class StationBlockedSlotConfiguration : IEntityTypeConfiguration<StationBlockedSlot>
{
    public void Configure(EntityTypeBuilder<StationBlockedSlot> builder)
    {
        builder.ToTable("StationBlockedSlots");
        builder.HasKey(b => b.Id);

        builder.Property(b => b.TimeSlot).IsRequired().HasMaxLength(16);
        builder.Property(b => b.Reason).HasMaxLength(255);

        builder.HasIndex(b => new { b.StationId, b.BlockedDate, b.TimeSlot }).IsUnique();

        builder.HasOne(b => b.Station)
            .WithMany(s => s.BlockedSlots)
            .HasForeignKey(b => b.StationId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}

public class ExperienceBookingConfiguration : IEntityTypeConfiguration<ExperienceBooking>
{
    public void Configure(EntityTypeBuilder<ExperienceBooking> builder)
    {
        builder.ToTable("ExperienceBookings");
        builder.HasKey(b => b.Id);

        builder.Property(b => b.BookingCode).IsRequired().HasMaxLength(32);
        builder.Property(b => b.TimeSlot).IsRequired().HasMaxLength(16);
        builder.Property(b => b.GuestName).IsRequired().HasMaxLength(150);
        builder.Property(b => b.GuestPhone).IsRequired().HasMaxLength(30);
        builder.Property(b => b.GuestEmail).HasMaxLength(255);
        builder.Property(b => b.SetupNotes).HasMaxLength(500);
        builder.Property(b => b.Status).IsRequired().HasMaxLength(20);
        builder.Property(b => b.QrToken).IsRequired().HasMaxLength(64);

        builder.HasIndex(b => b.BookingCode).IsUnique();
        builder.HasIndex(b => b.QrToken).IsUnique();
        builder.HasIndex(b => new { b.StationId, b.BookingDate, b.TimeSlot, b.Status });

        builder.HasOne(b => b.User)
            .WithMany(u => u.ExperienceBookings)
            .HasForeignKey(b => b.UserId)
            .OnDelete(DeleteBehavior.NoAction);

        builder.HasOne(b => b.Showroom)
            .WithMany(s => s.Bookings)
            .HasForeignKey(b => b.ShowroomId)
            .OnDelete(DeleteBehavior.NoAction);

        builder.HasOne(b => b.Station)
            .WithMany(s => s.Bookings)
            .HasForeignKey(b => b.StationId)
            .OnDelete(DeleteBehavior.NoAction);
    }
}

public class BookingItemConfiguration : IEntityTypeConfiguration<BookingItem>
{
    public void Configure(EntityTypeBuilder<BookingItem> builder)
    {
        builder.ToTable("BookingItems");
        builder.HasKey(i => i.Id);

        builder.HasOne(i => i.Booking)
            .WithMany(b => b.Items)
            .HasForeignKey(i => i.BookingId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasOne(i => i.Product)
            .WithMany(p => p.BookingItems)
            .HasForeignKey(i => i.ProductId)
            .OnDelete(DeleteBehavior.NoAction);

        builder.HasOne(i => i.Variant)
            .WithMany(v => v.BookingItems)
            .HasForeignKey(i => i.VariantId)
            .OnDelete(DeleteBehavior.NoAction);

        builder.HasOne(i => i.SavedConfig)
            .WithMany(s => s.BookingItems)
            .HasForeignKey(i => i.SavedConfigId)
            .OnDelete(DeleteBehavior.NoAction);
    }
}
