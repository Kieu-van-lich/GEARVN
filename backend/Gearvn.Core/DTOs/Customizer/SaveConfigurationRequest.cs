using System.ComponentModel.DataAnnotations;

namespace Gearvn.Core.DTOs.Customizer;

public class SaveConfigurationRequest
{
    [Required(ErrorMessage = "ProductSlug không được để trống.")]
    [MaxLength(150)]
    public string ProductSlug { get; set; } = string.Empty;

    public List<string> SelectedComponentCodes { get; set; } = [];

    [MaxLength(200)]
    public string? EngravingText { get; set; }

    public string? PreviewImageUrl { get; set; }
}
