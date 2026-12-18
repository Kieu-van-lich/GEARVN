using System.Text;
using Gearvn.Api.Middleware;
using Gearvn.Api.Services;
using Gearvn.Core.Interfaces;
using Gearvn.Infrastructure.Data;
using Gearvn.Infrastructure.Services.Admin;
using Gearvn.Infrastructure.Services.Ai;
using Gearvn.Infrastructure.Services.Auth;
using Gearvn.Infrastructure.Services.Catalog;
using Gearvn.Infrastructure.Services.Commerce;
using Gearvn.Infrastructure.Services.Customizer;
using Gearvn.Infrastructure.Services.Showroom;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using Microsoft.OpenApi;

var builder = WebApplication.CreateBuilder(args);

// Render injects PORT env var at runtime
var port = Environment.GetEnvironmentVariable("PORT");
if (!string.IsNullOrWhiteSpace(port))
{
    builder.WebHost.UseUrls($"http://0.0.0.0:{port}");
}

builder.Services.AddResponseCompression(options =>
{
    options.EnableForHttps = true;
});

builder.Services.AddControllers();
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(options =>
{
    options.AddSecurityDefinition("Bearer", new OpenApiSecurityScheme
    {
        Name = "Authorization",
        Type = SecuritySchemeType.Http,
        Scheme = "bearer",
        BearerFormat = "JWT",
        In = ParameterLocation.Header,
        Description = "Nhập JWT Bearer token (không cần tiền tố Bearer)."
    });

    options.AddSecurityRequirement(document => new OpenApiSecurityRequirement
    {
        [new OpenApiSecuritySchemeReference("Bearer", document)] = []
    });
});

// Auth, JWT & Google OAuth services
builder.Services.AddSingleton<IJwtTokenService, JwtTokenService>();
builder.Services.AddScoped<IGoogleTokenValidator, GoogleTokenValidator>();
builder.Services.AddScoped<IAuthService, AuthService>();

// Catalog & Contract-First AI Advisor services
builder.Services.AddScoped<ICatalogService, CatalogService>();
builder.Services.AddSingleton<AiObservabilityStore>();
builder.Services.AddSingleton<IAiCatalogSyncService, AiCatalogSyncService>();
builder.Services.AddHostedService<AiCatalogSyncHostedService>();
builder.Services.AddScoped<MockAiAdvisorService>();
var useRemoteAi = builder.Configuration.GetValue<bool>("AiService:UseRemote");
if (useRemoteAi)
{
    builder.Services.AddScoped<IAiAdvisorClient, HttpAiAdvisorService>();
}
else
{
    builder.Services.AddScoped<IAiAdvisorClient, MockAiAdvisorService>();
}

// Commerce, Checkout & SePay VietQR Webhook services
builder.Services.AddScoped<ICartService, CartService>();
builder.Services.AddScoped<IVoucherService, VoucherService>();
builder.Services.AddScoped<IOrderService, OrderService>();
builder.Services.AddScoped<ISepayPaymentService, SepayPaymentService>();

// 3D Customizer & Dynamic Pricing Engine
builder.Services.AddScoped<ICustomizerService, CustomizerService>();

// Showroom & Experience Booking Engine
builder.Services.AddScoped<IBookingService, BookingService>();

// Admin Management & Analytics APIs
builder.Services.AddScoped<IAdminAnalyticsService, AdminAnalyticsService>();
builder.Services.AddScoped<IAdminCatalogService, AdminCatalogService>();
builder.Services.AddScoped<IAdminOrderService, AdminOrderService>();
builder.Services.AddScoped<IAdminBookingService, AdminBookingService>();

// SQL Server (LocalDB / SQL Server local dev / Somee.com in production)
var connectionString = builder.Configuration.GetConnectionString("DefaultConnection");
if (!string.IsNullOrWhiteSpace(connectionString))
{
    builder.Services.AddDbContext<AppDbContext>(options =>
        options.UseSqlServer(connectionString, sql =>
        {
            sql.EnableRetryOnFailure(maxRetryCount: 3, maxRetryDelay: TimeSpan.FromSeconds(5), errorNumbersToAdd: null);
        }));
}
else
{
    builder.Services.AddDbContext<AppDbContext>(options => { });
}

// CORS for Vercel (datmall.vercel.app) and local Next.js dev
var allowedOrigins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>()
    ?? ["http://localhost:3000", "https://datmall.vercel.app"];

builder.Services.AddCors(options =>
{
    options.AddPolicy("FrontendCors", policy =>
    {
        policy.WithOrigins(allowedOrigins)
              .AllowAnyHeader()
              .AllowAnyMethod()
              .AllowCredentials();
    });
});

// Named HttpClient for Python FastAPI AI/ML Service (Hugging Face Spaces)
builder.Services.AddHttpClient("AiService", client =>
{
    var aiBaseUrl = builder.Configuration["AiService:BaseUrl"];
    if (!string.IsNullOrWhiteSpace(aiBaseUrl))
    {
        client.BaseAddress = new Uri(aiBaseUrl.TrimEnd('/') + "/");
    }
    client.Timeout = TimeSpan.FromSeconds(25);

    var aiApiKey = builder.Configuration["AiService:ApiKey"];
    if (!string.IsNullOrWhiteSpace(aiApiKey))
    {
        client.DefaultRequestHeaders.Add("X-API-Key", aiApiKey);
    }
});

// JWT Authentication (ready for Google OAuth + RBAC in Phase 1)
var jwtSecret = builder.Configuration["Jwt:SecretKey"];
if (!string.IsNullOrWhiteSpace(jwtSecret))
{
    var keyBytes = Encoding.UTF8.GetBytes(jwtSecret);
    builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
        .AddJwtBearer(options =>
        {
            options.TokenValidationParameters = new TokenValidationParameters
            {
                ValidateIssuer = true,
                ValidateAudience = true,
                ValidateLifetime = true,
                ValidateIssuerSigningKey = true,
                ValidIssuer = builder.Configuration["Jwt:Issuer"] ?? "Gearvn.Api",
                ValidAudience = builder.Configuration["Jwt:Audience"] ?? "Gearvn.Web",
                IssuerSigningKey = new SymmetricSecurityKey(keyBytes)
            };
        });
}
else
{
    builder.Services.AddAuthentication();
}

builder.Services.AddAuthorization();

if (builder.Environment.IsDevelopment() &&
    builder.Configuration.GetValue<bool>("LocalDevLauncher:Enabled"))
{
    builder.Services.AddHostedService<LocalDevOrchestratorHostedService>();
}

var app = builder.Build();

if (args.Contains("--seed", StringComparer.OrdinalIgnoreCase))
{
    using var scope = app.Services.CreateScope();
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    var logger = scope.ServiceProvider.GetRequiredService<ILoggerFactory>().CreateLogger("GearvnDbSeeder");
    await db.Database.MigrateAsync();
    await GearvnDbSeeder.SeedAsync(db, logger);
    return;
}

if (app.Environment.IsDevelopment() &&
    app.Configuration.GetValue<bool>("LocalDevLauncher:AutoMigrateAndSeed"))
{
    using var scope = app.Services.CreateScope();
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    var logger = scope.ServiceProvider.GetRequiredService<ILoggerFactory>().CreateLogger("GearvnDbAutoInit");
    try
    {
        await db.Database.MigrateAsync();
        await GearvnDbSeeder.SeedAsync(db, logger);
    }
    catch (Exception ex)
    {
        logger.LogError(
            ex,
            "Khong the tu dong Migrate/Seed SQL Server. Kiem tra dich vu MSSQLSERVER hoac ConnectionStrings:DefaultConnection.");
    }
}

app.UseMiddleware<GlobalExceptionMiddleware>();
app.UseResponseCompression();

if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();
}

app.UseCors("FrontendCors");
app.UseAuthentication();
app.UseAuthorization();

app.MapControllers();

app.Run();

public partial class Program
{
}
