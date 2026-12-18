using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;

namespace Gearvn.Core.Validation;

public sealed record NormalizedShippingAddress(
    string ReceiverName,
    string Phone,
    string ProvinceCity,
    string District,
    string Ward,
    string StreetDetail);

public sealed record AddressValidationResult(
    bool IsValid,
    IReadOnlyDictionary<string, string> FieldErrors,
    string? SummaryError,
    NormalizedShippingAddress? Normalized)
{
    public static AddressValidationResult Valid(NormalizedShippingAddress normalized) =>
        new(true, new Dictionary<string, string>(), null, normalized);

    public static AddressValidationResult Invalid(Dictionary<string, string> errors)
    {
        var summary = errors.Values.FirstOrDefault() ?? "Thông tin địa chỉ giao hàng chưa hợp lệ.";
        return new(false, errors, summary, null);
    }
}

public static partial class VietnamAddressValidator
{
    private static readonly string[] CanonicalProvinces =
    [
        "TP. Hồ Chí Minh", "Hà Nội", "Đà Nẵng", "Hải Phòng", "Cần Thơ",
        "Bình Dương", "Đồng Nai", "Bà Rịa - Vũng Tàu", "Khánh Hòa", "Thừa Thiên Huế",
        "An Giang", "Bắc Giang", "Bắc Kạn", "Bạc Liêu", "Bắc Ninh",
        "Bến Tre", "Bình Định", "Bình Phước", "Bình Thuận", "Cà Mau",
        "Cao Bằng", "Đắk Lắk", "Đắk Nông", "Điện Biên", "Đồng Tháp",
        "Gia Lai", "Hà Giang", "Hà Nam", "Hà Tĩnh", "Hải Dương",
        "Hậu Giang", "Hòa Bình", "Hưng Yên", "Kiên Giang", "Kon Tum",
        "Lai Châu", "Lâm Đồng", "Lạng Sơn", "Lào Cai", "Long An",
        "Nam Định", "Nghệ An", "Ninh Bình", "Ninh Thuận", "Phú Thọ",
        "Phú Yên", "Quảng Bình", "Quảng Nam", "Quảng Ngãi", "Quảng Ninh",
        "Quảng Trị", "Sóc Trăng", "Sơn La", "Tây Ninh", "Thái Bình",
        "Thái Nguyên", "Thanh Hóa", "Tiền Giang", "Trà Vinh", "Tuyên Quang",
        "Vĩnh Long", "Vĩnh Phúc", "Yên Bái"
    ];

    private static readonly Dictionary<string, Dictionary<string, string[]>> CuratedHierarchy =
        new(StringComparer.OrdinalIgnoreCase)
        {
            ["tp. ho chi minh"] = new(StringComparer.OrdinalIgnoreCase)
            {
                ["Quận 1"] = ["Phường Bến Nghé", "Phường Bến Thành", "Phường Cầu Kho", "Phường Cầu Ông Lãnh", "Phường Cô Giang", "Phường Đa Kao", "Phường Nguyễn Cư Trinh", "Phường Nguyễn Thái Bình", "Phường Phạm Ngũ Lão", "Phường Tân Định"],
                ["Quận 3"] = ["Phường Võ Thị Sáu", "Phường 1", "Phường 2", "Phường 3", "Phường 4", "Phường 5", "Phường 9", "Phường 10", "Phường 11", "Phường 12", "Phường 13", "Phường 14"],
                ["Quận 4"] = ["Phường 1", "Phường 2", "Phường 3", "Phường 4", "Phường 6", "Phường 8", "Phường 9", "Phường 13", "Phường 14", "Phường 15", "Phường 16", "Phường 18"],
                ["Quận 5"] = ["Phường 1", "Phường 2", "Phường 3", "Phường 4", "Phường 5", "Phường 7", "Phường 8", "Phường 9", "Phường 11", "Phường 12", "Phường 13", "Phường 14"],
                ["Quận 6"] = ["Phường 1", "Phường 2", "Phường 7", "Phường 10", "Phường 11", "Phường 12", "Phường 13", "Phường 14"],
                ["Quận 7"] = ["Phường Tân Phong", "Phường Tân Phú", "Phường Phú Mỹ", "Phường Tân Hưng", "Phường Tân Kiểng", "Phường Tân Quy", "Phường Tân Thuận Đông", "Phường Tân Thuận Tây", "Phường Bình Thuận", "Phường Phú Thuận"],
                ["Quận 8"] = ["Phường 1", "Phường 2", "Phường 4", "Phường 5", "Phường 6", "Phường 7", "Phường 14", "Phường 15", "Phường 16"],
                ["Quận 10"] = ["Phường 1", "Phường 2", "Phường 4", "Phường 6", "Phường 8", "Phường 9", "Phường 10", "Phường 12", "Phường 13", "Phường 14", "Phường 15"],
                ["Quận 11"] = ["Phường 1", "Phường 3", "Phường 5", "Phường 8", "Phường 10", "Phường 11", "Phường 14", "Phường 15", "Phường 16"],
                ["Quận 12"] = ["Phường Thạnh Xuân", "Phường Thạnh Lộc", "Phường Hiệp Thành", "Phường Thới An", "Phường Tân Chánh Hiệp", "Phường An Phú Đông", "Phường Tân Thới Hiệp", "Phường Trung Mỹ Tây", "Phường Đông Hưng Thuận"],
                ["Quận Bình Thạnh"] = ["Phường 1", "Phường 2", "Phường 3", "Phường 5", "Phường 6", "Phường 7", "Phường 11", "Phường 12", "Phường 13", "Phường 14", "Phường 15", "Phường 17", "Phường 19", "Phường 21", "Phường 22", "Phường 24", "Phường 25", "Phường 26", "Phường 27", "Phường 28"],
                ["Quận Phú Nhuận"] = ["Phường 1", "Phường 2", "Phường 3", "Phường 4", "Phường 5", "Phường 7", "Phường 8", "Phường 9", "Phường 10", "Phường 11", "Phường 13", "Phường 15", "Phường 17"],
                ["Quận Tân Bình"] = ["Phường 1", "Phường 2", "Phường 3", "Phường 4", "Phường 5", "Phường 6", "Phường 7", "Phường 10", "Phường 11", "Phường 12", "Phường 13", "Phường 14", "Phường 15"],
                ["Quận Tân Phú"] = ["Phường Tân Sơn Nhì", "Phường Tây Thạnh", "Phường Sơn Kỳ", "Phường Tân Quý", "Phường Tân Thành", "Phường Phú Thọ Hòa", "Phường Phú Thạnh", "Phường Hòa Thạnh", "Phường Hiệp Tân"],
                ["Quận Gò Vấp"] = ["Phường 1", "Phường 3", "Phường 4", "Phường 5", "Phường 6", "Phường 7", "Phường 8", "Phường 9", "Phường 10", "Phường 11", "Phường 12", "Phường 14", "Phường 16", "Phường 17"],
                ["Quận Bình Tân"] = ["Phường Bình Hưng Hòa", "Phường Bình Hưng Hòa A", "Phường Bình Hưng Hòa B", "Phường Bình Trị Đông", "Phường Bình Trị Đông A", "Phường Tân Tạo", "Phường An Lạc"],
                ["TP. Thủ Đức"] = ["Phường Thảo Điền", "Phường An Phú", "Phường An Khánh", "Phường Linh Trung", "Phường Linh Xuân", "Phường Linh Chiểu", "Phường Bình Thọ", "Phường Hiệp Bình Chánh", "Phường Hiệp Bình Phước", "Phường Phước Long A", "Phường Phước Long B", "Phường Tăng Nhơn Phú A"],
                ["Huyện Bình Chánh"] = ["Thị trấn Tân Túc", "Xã Bình Hưng", "Xã Vĩnh Lộc A", "Xã Vĩnh Lộc B", "Xã Phong Phú"],
                ["Huyện Hóc Môn"] = ["Thị trấn Hóc Môn", "Xã Bà Điểm", "Xã Đông Thạnh", "Xã Thới Tam Thôn", "Xã Trung Chánh"],
                ["Huyện Củ Chi"] = ["Thị trấn Củ Chi", "Xã Tân An Hội", "Xã Phước Vĩnh An", "Xã Trung An"],
                ["Huyện Nhà Bè"] = ["Thị trấn Nhà Bè", "Xã Phước Kiển", "Xã Nhơn Đức", "Xã Phú Xuân"],
                ["Huyện Cần Giờ"] = ["Thị trấn Cần Thạnh", "Xã Bình Khánh", "Xã Cần Thạnh"]
            },
            ["ha noi"] = new(StringComparer.OrdinalIgnoreCase)
            {
                ["Quận Hoàn Kiếm"] = ["Phường Hàng Bài", "Phường Trần Hưng Đạo", "Phường Lý Thái Tổ", "Phường Tràng Tiền", "Phường Phan Chu Trinh", "Phường Hàng Trống", "Phường Hàng Bạc", "Phường Hàng Bồ", "Phường Hàng Bông", "Phường Hàng Buồm", "Phường Hàng Đào", "Phường Hàng Gai", "Phường Hàng Mã", "Phường Cửa Đông", "Phường Cửa Nam", "Phường Đồng Xuân", "Phường Chương Dương", "Phường Phúc Tân"],
                ["Quận Ba Đình"] = ["Phường Điện Biên", "Phường Kim Mã", "Phường Giảng Võ", "Phường Liễu Giai", "Phường Ngọc Khánh", "Phường Cống Vị", "Phường Đội Cấn", "Phường Ngọc Hà", "Phường Quán Thánh", "Phường Thành Công", "Phường Trúc Bạch", "Phường Vĩnh Phúc"],
                ["Quận Đống Đa"] = ["Phường Láng Hạ", "Phường Láng Thượng", "Phường Ô Chợ Dừa", "Phường Trung Liệt", "Phường Thái Thịnh", "Phường Khâm Thiên", "Phường Quang Trung", "Phường Cát Linh", "Phường Hàng Bột", "Phường Nam Đồng", "Phường Ngã Tư Sở", "Phường Phương Liên", "Phường Thịnh Quang", "Phường Trung Tự", "Phường Văn Chương", "Phường Văn Miếu"],
                ["Quận Hai Bà Trưng"] = ["Phường Bạch Mai", "Phường Lê Đại Hành", "Phường Minh Khai", "Phường Phố Huế", "Phường Vĩnh Tuy", "Phường Bách Khoa", "Phường Đồng Nhân", "Phường Nguyễn Du", "Phường Phạm Đình Hổ", "Phường Thanh Nhàn", "Phường Trương Định"],
                ["Quận Cầu Giấy"] = ["Phường Dịch Vọng", "Phường Dịch Vọng Hậu", "Phường Nghĩa Tân", "Phường Nghĩa Đô", "Phường Trung Hòa", "Phường Yên Hòa", "Phường Quan Hoa", "Phường Mai Dịch"],
                ["Quận Thanh Xuân"] = ["Phường Nhân Chính", "Phường Thanh Xuân Trung", "Phường Thanh Xuân Bắc", "Phường Thanh Xuân Nam", "Phường Khương Trung", "Phường Khương Mai", "Phường Khương Đình", "Phường Thượng Đình", "Phường Hạ Đình", "Phường Kim Giang", "Phường Phương Liệt"],
                ["Quận Tây Hồ"] = ["Phường Quảng An", "Phường Xuân La", "Phường Nhật Tân", "Phường Thụy Khuê", "Phường Bưởi", "Phường Phú Thượng", "Phường Tứ Liên", "Phường Yên Phụ"],
                ["Quận Hoàng Mai"] = ["Phường Định Công", "Phường Đại Kim", "Phường Giáp Bát", "Phường Hoàng Liệt", "Phường Lĩnh Nam", "Phường Mai Động", "Phường Tân Mai", "Phường Thịnh Liệt", "Phường Trần Phú", "Phường Tương Mai", "Phường Vĩnh Hưng", "Phường Yên Sở"],
                ["Quận Nam Từ Liêm"] = ["Phường Mỹ Đình 1", "Phường Mỹ Đình 2", "Phường Mễ Trì", "Phường Cầu Diễn", "Phường Phú Đô", "Phường Trung Văn", "Phường Xuân Phương", "Phường Phương Canh", "Phường Đại Mỗ", "Phường Tây Mỗ"],
                ["Quận Bắc Từ Liêm"] = ["Phường Cổ Nhuế 1", "Phường Cổ Nhuế 2", "Phường Xuân Tảo", "Phường Xuân Đỉnh", "Phường Phú Diễn", "Phường Phúc Diễn", "Phường Minh Khai", "Phường Đức Thắng"],
                ["Quận Long Biên"] = ["Phường Bồ Đề", "Phường Gia Thụy", "Phường Long Biên", "Phường Việt Hưng", "Phường Ngọc Lâm", "Phường Ngọc Thụy", "Phường Sài Đồng", "Phường Thạch Bàn", "Phường Phúc Lợi", "Phường Đức Giang"],
                ["Quận Hà Đông"] = ["Phường Văn Quán", "Phường Mộ Lao", "Phường Nguyễn Trãi", "Phường Quang Trung", "Phường Hà Cầu", "Phường La Khê", "Phường Dương Nội", "Phường Vạn Phúc", "Phường Phúc La", "Phường Yên Nghĩa", "Phường Kiến Hưng"],
                ["Huyện Gia Lâm"] = ["Thị trấn Trâu Quỳ", "Thị trấn Yên Viên", "Xã Đa Tốn", "Xã Kiêu Kỵ"],
                ["Huyện Đông Anh"] = ["Thị trấn Đông Anh", "Xã Hải Bối", "Xã Kim Chung", "Xã Vĩnh Ngọc"],
                ["Huyện Thanh Trì"] = ["Thị trấn Văn Điển", "Xã Tứ Hiệp", "Xã Tân Triều", "Xã Ngũ Hiệp"]
            },
            ["da nang"] = new(StringComparer.OrdinalIgnoreCase)
            {
                ["Quận Hải Châu"] = ["Phường Thạch Thang", "Phường Hải Châu 1", "Phường Hải Châu 2", "Phường Phước Ninh", "Phường Hòa Thuận Đông", "Phường Hòa Thuận Tây", "Phường Nam Dương", "Phường Bình Hiên", "Phường Thanh Bình"],
                ["Quận Thanh Khê"] = ["Phường Thạc Gián", "Phường Vĩnh Trung", "Phường Chính Gián", "Phường An Khê", "Phường Xuân Hà", "Phường Tam Thuận"],
                ["Quận Sơn Trà"] = ["Phường An Hải Bắc", "Phường An Hải Tây", "Phường An Hải Đông", "Phường Phước Mỹ", "Phường Mân Thái", "Phường Nại Hiên Đông", "Phường Thọ Quang"],
                ["Quận Ngũ Hành Sơn"] = ["Phường Mỹ An", "Phường Khuê Mỹ", "Phường Hòa Hải", "Phường Hòa Quý"],
                ["Quận Cẩm Lệ"] = ["Phường Khuê Trung", "Phường Hòa Thọ Đông", "Phường Hòa Thọ Tây", "Phường Hòa Xuân", "Phường Hòa An"],
                ["Quận Liên Chiểu"] = ["Phường Hòa Khánh Bắc", "Phường Hòa Khánh Nam", "Phường Hòa Minh", "Phường Hòa Hiệp Nam"]
            },
            ["hai phong"] = new(StringComparer.OrdinalIgnoreCase)
            {
                ["Quận Hồng Bàng"] = ["Phường Hoàng Văn Thụ", "Phường Minh Khai", "Phường Phan Bội Châu", "Phường Sở Dầu", "Phường Thượng Lý"],
                ["Quận Ngô Quyền"] = ["Phường Cầu Đất", "Phường Lạch Tray", "Phường Máy Tơ", "Phường Đằng Giang", "Phường Gia Viên"],
                ["Quận Lê Chân"] = ["Phường An Biên", "Phường Cát Dài", "Phường Kênh Dương", "Phường Trần Nguyên Hãn", "Phường Dư Hàng"],
                ["Quận Hải An"] = ["Phường Đằng Hải", "Phường Đằng Lâm", "Phường Đông Hải 1", "Phường Cát Bi"]
            },
            ["can tho"] = new(StringComparer.OrdinalIgnoreCase)
            {
                ["Quận Ninh Kiều"] = ["Phường Tân An", "Phường Xuân Khánh", "Phường An Hòa", "Phường Hưng Lợi", "Phường Cái Khế", "Phường An Cư", "Phường An Khánh"],
                ["Quận Bình Thủy"] = ["Phường Bình Thủy", "Phường An Thới", "Phường Trà Nóc"],
                ["Quận Cái Răng"] = ["Phường Lê Bình", "Phường Hưng Phú", "Phường Hưng Thạnh"]
            },
            ["binh duong"] = new(StringComparer.OrdinalIgnoreCase)
            {
                ["TP. Thủ Dầu Một"] = ["Phường Phú Cường", "Phường Phú Hòa", "Phường Chánh Nghĩa", "Phường Hiệp Thành"],
                ["TP. Dĩ An"] = ["Phường Dĩ An", "Phường An Bình", "Phường Đông Hòa", "Phường Tân Đông Hiệp"],
                ["TP. Thuận An"] = ["Phường Lái Thiêu", "Phường An Phú", "Phường Thuận Giao", "Phường Bình Hòa"]
            },
            ["dong nai"] = new(StringComparer.OrdinalIgnoreCase)
            {
                ["TP. Biên Hòa"] = ["Phường Quyết Thắng", "Phường Thống Nhất", "Phường Tân Hiệp", "Phường Tam Hiệp", "Phường Trảng Dài"],
                ["TP. Long Khánh"] = ["Phường Xuân An", "Phường Xuân Bình", "Phường Xuân Hòa"]
            },
            ["khanh hoa"] = new(StringComparer.OrdinalIgnoreCase)
            {
                ["TP. Nha Trang"] = ["Phường Lộc Thọ", "Phường Tân Lập", "Phường Phước Tiến", "Phường Vĩnh Hải"],
                ["TP. Cam Ranh"] = ["Phường Cam Lộc", "Phường Cam Lợi", "Phường Ba Ngòi"]
            },
            ["thua thien hue"] = new(StringComparer.OrdinalIgnoreCase)
            {
                ["TP. Huế"] = ["Phường Vĩnh Ninh", "Phường Phú Hội", "Phường Phú Nhuận", "Phường Xuân Phú"]
            },
            ["ba ria - vung tau"] = new(StringComparer.OrdinalIgnoreCase)
            {
                ["TP. Vũng Tàu"] = ["Phường 1", "Phường 2", "Phường 7", "Phường 8", "Phường Thắng Tam"],
                ["TP. Bà Rịa"] = ["Phường Phước Trung", "Phường Phước Hiệp", "Phường Long Toàn"]
            }
        };

    private static readonly Dictionary<string, string> ProvinceKeyToCanonical = BuildProvinceLookup();
    private static readonly Dictionary<string, HashSet<string>> KnownDistrictProvinces = BuildDistrictLookup();
    private static readonly Dictionary<string, HashSet<(string ProvinceKey, string DistrictKey)>> KnownWardLocations = BuildWardLookup();

    [GeneratedRegex(@"^(0|\+?84)(3|5|7|8|9|2)[0-9]{7,9}$")]
    private static partial Regex VnPhoneRegex();

    public static AddressValidationResult Validate(
        string? receiverName,
        string? phone,
        string? provinceCity,
        string? district,
        string? ward,
        string? streetDetail)
    {
        var errors = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);

        var cleanName = CollapseWhitespace(receiverName);
        if (cleanName.Length < 2 || cleanName.Length > 150)
        {
            errors["receiverName"] = "Họ tên người nhận phải từ 2 đến 150 ký tự.";
        }

        var cleanPhone = CollapseWhitespace(phone);
        var compactPhone = Regex.Replace(cleanPhone, @"[\s.\-()]+", "");
        if (string.IsNullOrWhiteSpace(compactPhone) || !VnPhoneRegex().IsMatch(compactPhone))
        {
            errors["phone"] = "Số điện thoại Việt Nam chưa hợp lệ (ví dụ: 0901234567).";
        }

        var cleanProvinceRaw = CollapseWhitespace(provinceCity);
        var resolvedProvinceKey = ResolveProvinceKey(cleanProvinceRaw);
        string? canonicalProvince = null;
        if (string.IsNullOrEmpty(cleanProvinceRaw))
        {
            errors["provinceCity"] = "Vui lòng chọn Tỉnh / Thành phố.";
        }
        else if (resolvedProvinceKey is null || !ProvinceKeyToCanonical.TryGetValue(resolvedProvinceKey, out canonicalProvince))
        {
            errors["provinceCity"] = "Tỉnh / Thành phố không hợp lệ theo danh mục hành chính Việt Nam.";
        }

        var cleanDistrictRaw = CollapseWhitespace(district);
        var cleanDistrictKey = NormalizeAdminUnitKey(cleanDistrictRaw, stripDistrictPrefix: true);
        var cleanDistrictFinal = cleanDistrictRaw;

        if (!string.IsNullOrEmpty(cleanDistrictRaw))
        {
            if (cleanDistrictRaw.Length < 2 || cleanDistrictRaw.Length > 100)
            {
                errors["district"] = "Quận / Huyện phải từ 2 đến 100 ký tự.";
            }
            else if (resolvedProvinceKey is not null)
            {
                if (CuratedHierarchy.TryGetValue(resolvedProvinceKey, out var districtsInProvince))
                {
                    var matchedDistrict = districtsInProvince.Keys.FirstOrDefault(
                        d => NormalizeAdminUnitKey(d, stripDistrictPrefix: true) == cleanDistrictKey);

                    if (matchedDistrict is not null)
                    {
                        cleanDistrictFinal = matchedDistrict;
                    }
                    else
                    {
                        errors["district"] = "Quận / Huyện không thuộc Tỉnh / Thành phố đã chọn.";
                    }
                }
                else if (KnownDistrictProvinces.TryGetValue(cleanDistrictKey, out var ownedByProvinces) &&
                         !ownedByProvinces.Contains(resolvedProvinceKey))
                {
                    errors["district"] = "Quận / Huyện không thuộc Tỉnh / Thành phố đã chọn.";
                }
            }
        }

        var cleanWardRaw = CollapseWhitespace(ward);
        var cleanWardKey = NormalizeAdminUnitKey(cleanWardRaw, stripDistrictPrefix: false);
        var cleanWardFinal = cleanWardRaw;

        if (cleanWardRaw.Length < 2 || cleanWardRaw.Length > 100)
        {
            errors["ward"] = "Phường / Xã phải từ 2 đến 100 ký tự.";
        }
        else if (resolvedProvinceKey is not null && !errors.ContainsKey("district"))
        {
            if (CuratedHierarchy.TryGetValue(resolvedProvinceKey, out var districtsInProvince))
            {
                if (!string.IsNullOrEmpty(cleanDistrictKey))
                {
                    var matchedDistrict = districtsInProvince.FirstOrDefault(
                        kv => NormalizeAdminUnitKey(kv.Key, stripDistrictPrefix: true) == cleanDistrictKey);

                    if (!string.IsNullOrEmpty(matchedDistrict.Key))
                    {
                        var matchedWard = matchedDistrict.Value.FirstOrDefault(
                            w => NormalizeAdminUnitKey(w, stripDistrictPrefix: false) == cleanWardKey);

                        if (matchedWard is not null)
                        {
                            cleanWardFinal = matchedWard;
                        }
                        else if (KnownWardLocations.TryGetValue(cleanWardKey, out var wardOwners))
                        {
                            var districtNormKey = NormalizeAdminUnitKey(matchedDistrict.Key, stripDistrictPrefix: true);
                            var belongsHere = wardOwners.Any(o =>
                                o.ProvinceKey == resolvedProvinceKey && o.DistrictKey == districtNormKey);
                            if (!belongsHere)
                            {
                                errors["ward"] = "Phường / Xã không thuộc Quận / Huyện đã chọn.";
                            }
                        }
                        else
                        {
                            errors["ward"] = "Phường / Xã không thuộc Quận / Huyện đã chọn.";
                        }
                    }
                }
                else if (KnownWardLocations.TryGetValue(cleanWardKey, out var wardOwners) &&
                         wardOwners.All(o => o.ProvinceKey != resolvedProvinceKey))
                {
                    errors["ward"] = "Phường / Xã không thuộc Tỉnh / Thành phố đã chọn.";
                }
            }
            else if (KnownWardLocations.TryGetValue(cleanWardKey, out var wardOwners) &&
                     wardOwners.All(o => o.ProvinceKey != resolvedProvinceKey))
            {
                errors["ward"] = "Phường / Xã không thuộc Tỉnh / Thành phố đã chọn.";
            }
        }

        var cleanStreet = CollapseWhitespace(streetDetail);
        if (cleanStreet.Length < 3 || cleanStreet.Length > 255)
        {
            errors["streetDetail"] = "Số nhà, tên đường phải từ 3 đến 255 ký tự.";
        }

        if (errors.Count > 0)
        {
            return AddressValidationResult.Invalid(errors);
        }

        return AddressValidationResult.Valid(new NormalizedShippingAddress(
            ReceiverName: cleanName,
            Phone: cleanPhone,
            ProvinceCity: canonicalProvince ?? cleanProvinceRaw,
            District: cleanDistrictFinal,
            Ward: cleanWardFinal,
            StreetDetail: cleanStreet));
    }

    public static string CollapseWhitespace(string? value)
    {
        if (string.IsNullOrWhiteSpace(value)) return string.Empty;
        return Regex.Replace(value.Trim(), @"\s+", " ");
    }

    public static string NormalizeAscii(string? value)
    {
        if (string.IsNullOrWhiteSpace(value)) return string.Empty;
        var collapsed = CollapseWhitespace(value).Replace('đ', 'd').Replace('Đ', 'D');
        var decomposed = collapsed.Normalize(NormalizationForm.FormD);
        var sb = new StringBuilder(decomposed.Length);
        foreach (var ch in decomposed)
        {
            if (CharUnicodeInfo.GetUnicodeCategory(ch) != UnicodeCategory.NonSpacingMark)
            {
                sb.Append(ch);
            }
        }
        return sb.ToString().Normalize(NormalizationForm.FormC).ToLowerInvariant();
    }

    private static string? ResolveProvinceKey(string? rawProvince)
    {
        var key = NormalizeAscii(rawProvince);
        if (string.IsNullOrEmpty(key)) return null;

        key = Regex.Replace(key, @"^(thanh pho|tinh|tp\.?|t\.p\.?)\s+", "").Trim();
        key = key.Replace("–", "-").Replace("—", "-");
        key = Regex.Replace(key, @"\s*-\s*", " - ");

        if (key is "hcm" or "tphcm" or "tp hcm" or "tp.hcm" or "ho chi minh" or "sai gon" ||
            key.Contains("ho chi minh"))
        {
            return "tp. ho chi minh";
        }
        if (key is "hn" or "ha noi" or "thudo ha noi" || key == "ha noi")
        {
            return "ha noi";
        }
        if (key is "dn" or "da nang")
        {
            return "da nang";
        }
        if (key is "hp" or "hai phong")
        {
            return "hai phong";
        }
        if (key is "ct" or "can tho")
        {
            return "can tho";
        }
        if (key is "hue" or "thua thien hue" or "thua thien - hue")
        {
            return "thua thien hue";
        }
        if (key is "brvt" or "vung tau" or "ba ria vung tau" or "ba ria - vung tau")
        {
            return "ba ria - vung tau";
        }

        if (ProvinceKeyToCanonical.ContainsKey(key))
        {
            return key;
        }

        return null;
    }

    private static string NormalizeAdminUnitKey(string? raw, bool stripDistrictPrefix)
    {
        var key = NormalizeAscii(raw);
        if (string.IsNullOrEmpty(key)) return string.Empty;

        key = Regex.Replace(key, @"[.,]+", " ");
        key = Regex.Replace(key, @"\s+", " ").Trim();

        key = stripDistrictPrefix
            ? Regex.Replace(key, @"^(quan|q|huyen|h|thi xa|tx|thanh pho|tp)\s+", "")
            : Regex.Replace(key, @"^(phuong|p|xa|x|thi tran|tt)\s+", "");

        if (Regex.IsMatch(key, @"^0+[1-9][0-9]*$"))
        {
            key = int.Parse(key, CultureInfo.InvariantCulture).ToString(CultureInfo.InvariantCulture);
        }

        return key.Trim();
    }

    private static Dictionary<string, string> BuildProvinceLookup()
    {
        var map = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        foreach (var canonical in CanonicalProvinces)
        {
            var norm = NormalizeAscii(canonical);
            var stripped = Regex.Replace(norm, @"^(tp\.?|thanh pho|tinh)\s+", "").Trim();
            map[norm] = canonical;
            if (!map.ContainsKey(stripped))
            {
                map[stripped] = canonical;
            }
        }
        map["tp. ho chi minh"] = "TP. Hồ Chí Minh";
        return map;
    }

    private static Dictionary<string, HashSet<string>> BuildDistrictLookup()
    {
        var map = new Dictionary<string, HashSet<string>>(StringComparer.OrdinalIgnoreCase);
        foreach (var (provKey, districts) in CuratedHierarchy)
        {
            foreach (var dName in districts.Keys)
            {
                var dKey = NormalizeAdminUnitKey(dName, stripDistrictPrefix: true);
                if (!map.TryGetValue(dKey, out var set))
                {
                    set = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
                    map[dKey] = set;
                }
                set.Add(provKey);
            }
        }
        return map;
    }

    private static Dictionary<string, HashSet<(string ProvinceKey, string DistrictKey)>> BuildWardLookup()
    {
        var map = new Dictionary<string, HashSet<(string, string)>>(StringComparer.OrdinalIgnoreCase);
        foreach (var (provKey, districts) in CuratedHierarchy)
        {
            foreach (var (dName, wards) in districts)
            {
                var dKey = NormalizeAdminUnitKey(dName, stripDistrictPrefix: true);
                foreach (var ward in wards)
                {
                    var wKey = NormalizeAdminUnitKey(ward, stripDistrictPrefix: false);
                    if (!map.TryGetValue(wKey, out var set))
                    {
                        set = [];
                        map[wKey] = set;
                    }
                    set.Add((provKey, dKey));
                }
            }
        }
        return map;
    }
}
