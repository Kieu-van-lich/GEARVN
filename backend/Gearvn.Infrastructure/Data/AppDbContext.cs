using Gearvn.Core.Entities;
using Microsoft.EntityFrameworkCore;

namespace Gearvn.Infrastructure.Data;

public class AppDbContext : DbContext
{
    public AppDbContext(DbContextOptions<AppDbContext> options) : base(options)
    {
    }

    // 1. Auth & Users
    public DbSet<User> Users => Set<User>();
    public DbSet<Address> Addresses => Set<Address>();
    public DbSet<UserSession> UserSessions => Set<UserSession>();
    public DbSet<AuthToken> AuthTokens => Set<AuthToken>();

    // 2. Catalog & Gaming Gear
    public DbSet<Category> Categories => Set<Category>();
    public DbSet<Product> Products => Set<Product>();
    public DbSet<ProductVariant> ProductVariants => Set<ProductVariant>();
    public DbSet<ProductImage> ProductImages => Set<ProductImage>();
    public DbSet<Review> Reviews => Set<Review>();
    public DbSet<WishlistItem> WishlistItems => Set<WishlistItem>();
    public DbSet<BackInStockSubscription> BackInStockSubscriptions => Set<BackInStockSubscription>();

    // 3. 3D Customizer
    public DbSet<CustomComponentGroup> CustomComponentGroups => Set<CustomComponentGroup>();
    public DbSet<CustomComponent> CustomComponents => Set<CustomComponent>();
    public DbSet<SavedConfiguration> SavedConfigurations => Set<SavedConfiguration>();

    // 4. Cart, Voucher, Order & SePay VietQR
    public DbSet<Cart> Carts => Set<Cart>();
    public DbSet<CartItem> CartItems => Set<CartItem>();
    public DbSet<Voucher> Vouchers => Set<Voucher>();
    public DbSet<VoucherUsage> VoucherUsages => Set<VoucherUsage>();
    public DbSet<Order> Orders => Set<Order>();
    public DbSet<PaymentTransaction> PaymentTransactions => Set<PaymentTransaction>();
    public DbSet<OrderItem> OrderItems => Set<OrderItem>();
    public DbSet<OrderStatusHistory> OrderStatusHistories => Set<OrderStatusHistory>();
    public DbSet<OrderIdempotencyRecord> OrderIdempotencyRecords => Set<OrderIdempotencyRecord>();
    public DbSet<ReturnWarrantyRequest> ReturnWarrantyRequests => Set<ReturnWarrantyRequest>();

    // 5. Showroom Experience Booking
    public DbSet<Showroom> Showrooms => Set<Showroom>();
    public DbSet<ExperienceStation> ExperienceStations => Set<ExperienceStation>();
    public DbSet<StationBlockedSlot> StationBlockedSlots => Set<StationBlockedSlot>();
    public DbSet<ExperienceBooking> ExperienceBookings => Set<ExperienceBooking>();
    public DbSet<BookingItem> BookingItems => Set<BookingItem>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);
        modelBuilder.ApplyConfigurationsFromAssembly(typeof(AppDbContext).Assembly);
    }
}
