using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Gearvn.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class PolishDatabaseConstraints : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_Reviews_ProductId",
                table: "Reviews");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Vouchers_Values",
                table: "Vouchers",
                sql: "[DiscountValue] > 0 AND [MinOrderValue] >= 0 AND [UsedCount] >= 0");

            migrationBuilder.AddCheckConstraint(
                name: "CK_SavedConfigurations_ComputedPrice",
                table: "SavedConfigurations",
                sql: "[ComputedPrice] >= 0");

            migrationBuilder.CreateIndex(
                name: "IX_Reviews_ProductId_UserId",
                table: "Reviews",
                columns: new[] { "ProductId", "UserId" },
                unique: true);

            migrationBuilder.AddCheckConstraint(
                name: "CK_Reviews_Rating",
                table: "Reviews",
                sql: "[Rating] >= 1 AND [Rating] <= 5");

            migrationBuilder.AddCheckConstraint(
                name: "CK_ProductVariants_PriceOverride",
                table: "ProductVariants",
                sql: "[PriceOverride] IS NULL OR [PriceOverride] >= 0");

            migrationBuilder.AddCheckConstraint(
                name: "CK_ProductVariants_StockQty",
                table: "ProductVariants",
                sql: "[StockQty] >= 0");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Products_BasePrice",
                table: "Products",
                sql: "[BasePrice] >= 0");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Orders_Amounts",
                table: "Orders",
                sql: "[Subtotal] >= 0 AND [DiscountAmount] >= 0 AND [ShippingFee] >= 0 AND [TotalAmount] >= 0");

            migrationBuilder.AddCheckConstraint(
                name: "CK_OrderItems_Quantity_Price",
                table: "OrderItems",
                sql: "[Quantity] > 0 AND [UnitPriceSnapshot] >= 0");

            migrationBuilder.AddCheckConstraint(
                name: "CK_CustomComponents_StockQty",
                table: "CustomComponents",
                sql: "[StockQty] >= 0");

            migrationBuilder.AddCheckConstraint(
                name: "CK_CartItems_Quantity",
                table: "CartItems",
                sql: "[Quantity] > 0");

            migrationBuilder.AddCheckConstraint(
                name: "CK_CartItems_VariantOrCustom",
                table: "CartItems",
                sql: "NOT ([VariantId] IS NOT NULL AND [SavedConfigId] IS NOT NULL)");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "CK_Vouchers_Values",
                table: "Vouchers");

            migrationBuilder.DropCheckConstraint(
                name: "CK_SavedConfigurations_ComputedPrice",
                table: "SavedConfigurations");

            migrationBuilder.DropIndex(
                name: "IX_Reviews_ProductId_UserId",
                table: "Reviews");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Reviews_Rating",
                table: "Reviews");

            migrationBuilder.DropCheckConstraint(
                name: "CK_ProductVariants_PriceOverride",
                table: "ProductVariants");

            migrationBuilder.DropCheckConstraint(
                name: "CK_ProductVariants_StockQty",
                table: "ProductVariants");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Products_BasePrice",
                table: "Products");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Orders_Amounts",
                table: "Orders");

            migrationBuilder.DropCheckConstraint(
                name: "CK_OrderItems_Quantity_Price",
                table: "OrderItems");

            migrationBuilder.DropCheckConstraint(
                name: "CK_CustomComponents_StockQty",
                table: "CustomComponents");

            migrationBuilder.DropCheckConstraint(
                name: "CK_CartItems_Quantity",
                table: "CartItems");

            migrationBuilder.DropCheckConstraint(
                name: "CK_CartItems_VariantOrCustom",
                table: "CartItems");

            migrationBuilder.CreateIndex(
                name: "IX_Reviews_ProductId",
                table: "Reviews",
                column: "ProductId");
        }
    }
}
