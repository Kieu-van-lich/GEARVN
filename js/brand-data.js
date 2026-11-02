/* ==========================================================================
   SONANCE — ARC-01 | CENTRALIZED BRAND, VARIANT & PRODUCT CONFIGURATION
   ========================================================================== */

(function (global) {
  'use strict';

  const SONANCE = (global.SONANCE = global.SONANCE || {});

  SONANCE.DATA = {
    brandName: 'SONANCE',
    productName: 'ARC-01',
    productCategory: 'Tai nghe Không gian Mở Chuẩn Kiến trúc',
    targetCustomer: 'Kiến trúc sư âm thanh, kỹ sư mastering và những người theo đuổi chủ nghĩa thiết kế thuần khiết',
    basePrice: 890,
    currency: '$',
    slogan: 'Tĩnh lặng, Khắc họa trên Titanium.',
    shortDescription:
      'Gia công từ titanium cấp hàng không vũ trụ Grade-5 nguyên khối, trang bị màng loa beryllium tinh khiết 50mm, ống dẫn âm đồng vermilion và đệm da cừu Ý làm thủ công.',

    variants: [
      {
        id: 'obsidian-vermilion',
        code: 'ARC-01 // ED.01-OV',
        name: 'Obsidian Vermilion',
        shortLabel: 'Phiên bản Chữ ký',
        materials: 'Titanium phay xước ám khói · Vòng hợp kim Đỏ Chu Sa · Da cừu Than chì',
        finishNote: 'Titanium Grade-5 phủ PVD phay xước tối màu kết hợp cùng vòng dẫn âm anodized đỏ chu sa đặc trưng của xưởng.',
        cssAccent: '#D84A2E',
        cssGlow: 'rgba(216, 74, 46, 0.20)',
        swatchPrimary: '#4E4C49',
        swatchCushion: '#18191C',
        swatchAccent: '#C9522B',
        imageFilter: 'none',
        pbr: {
          metalColor: 0x86827b,
          metalRoughness: 0.25,
          metalMetalness: 0.90,
          rodColor: 0x9e9a93,
          ringColor: 0xd4522a,
          ringRoughness: 0.23,
          ringMetalness: 0.86,
          leatherColor: 0x1a1b1f,
          meshColor: 0x6e6c68,
          driverColor: 0xd98e62
        }
      },
      {
        id: 'raw-titanium',
        code: 'ARC-01 // ED.02-RT',
        name: 'Raw Titanium',
        shortLabel: 'Hợp kim Nguyên bản',
        materials: 'Titanium bạc thổi hạt satin · Vòng Đồng thau Champagne · Da cừu Sắc đá',
        finishNote: 'Titanium hàng không nguyên chất tiện phay satin bóng mờ phối cùng viền âm học đồng thau champagne ấm áp.',
        cssAccent: '#C89B6E',
        cssGlow: 'rgba(200, 155, 110, 0.20)',
        swatchPrimary: '#B8B7B2',
        swatchCushion: '#2B2B2E',
        swatchAccent: '#C89B6E',
        imageFilter: 'brightness(1.08) saturate(0.82)',
        pbr: {
          metalColor: 0xc2c1bc,
          metalRoughness: 0.23,
          metalMetalness: 0.94,
          rodColor: 0xd4d3ce,
          ringColor: 0xc89662,
          ringRoughness: 0.22,
          ringMetalness: 0.90,
          leatherColor: 0x262629,
          meshColor: 0x767571,
          driverColor: 0xd8a46e
        }
      },
      {
        id: 'cobalt-nocturne',
        code: 'ARC-01 // ED.03-CN',
        name: 'Cobalt Nocturne',
        shortLabel: 'Phong cách Studio Bí mật',
        materials: 'Titanium phủ PVD Carbon mờ · Vòng Xanh Cobalt thẫm · Da cừu Đêm sâu',
        finishNote: 'Bề mặt PVD carbon bóng mờ chống phản quang tối đa, chế tác chuyên dụng cho các phòng thu mastering tối giản.',
        cssAccent: '#4D82B8',
        cssGlow: 'rgba(77, 130, 184, 0.22)',
        swatchPrimary: '#23252A',
        swatchCushion: '#111215',
        swatchAccent: '#4D82B8',
        imageFilter: 'hue-rotate(188deg) saturate(0.85) brightness(0.95)',
        pbr: {
          metalColor: 0x2c2e34,
          metalRoughness: 0.33,
          metalMetalness: 0.87,
          rodColor: 0x4a4d56,
          ringColor: 0x3d73ab,
          ringRoughness: 0.25,
          ringMetalness: 0.88,
          leatherColor: 0x111215,
          meshColor: 0x25272c,
          driverColor: 0x5c8ec2
        }
      },
      {
        id: 'sage-mineral',
        code: 'ARC-01 // ED.04-SM',
        name: 'Sage Mineral',
        shortLabel: 'Lưu trữ Kiến trúc',
        materials: 'Hợp kim Anodized Men ngọc · Vòng Đồng cổ Bronze · Da cừu Nâu Espresso',
        finishNote: 'Xử lý anodized oxit khoáng tự nhiên lấy cảm hứng từ đồng phong hóa Bắc Âu và phiến đá kiến trúc brutalist.',
        cssAccent: '#7C9A82',
        cssGlow: 'rgba(124, 154, 130, 0.21)',
        swatchPrimary: '#6E7B71',
        swatchCushion: '#231F1D',
        swatchAccent: '#B5835A',
        imageFilter: 'hue-rotate(68deg) saturate(0.72) brightness(1.02)',
        pbr: {
          metalColor: 0x738075,
          metalRoughness: 0.28,
          metalMetalness: 0.88,
          rodColor: 0x959d96,
          ringColor: 0xb67d50,
          ringRoughness: 0.25,
          ringMetalness: 0.87,
          leatherColor: 0x221e1c,
          meshColor: 0x464d47,
          driverColor: 0xc98b5b
        }
      }
    ],

    options: [
      {
        id: 'standard-studio',
        name: 'Bộ Atelier Tiêu Chuẩn',
        detail: 'Cáp bện OFC 3.5mm / 6.35mm + Hộp đúc Len Monolith',
        priceDelta: 0
      },
      {
        id: 'mastering-xlr',
        name: 'Bộ Mastering XLR Cân Bằng',
        detail: 'Bổ sung cáp tham chiếu 4-Pin XLR mạ bạc + 4.4mm Pentaconn',
        priceDelta: 70
      },
      {
        id: 'monogram-edition',
        name: 'Phiên Bản Khắc Tên Độc Bản',
        detail: 'Khắc laser chính xác 3 chữ cái viết tắt mặt trong gọng titanium',
        priceDelta: 40
      }
    ],

    features: [
      {
        index: '01',
        id: 'driver',
        partLabel: 'MÀNG LOA BERYLLIUM TINH KHIẾT 50MM & CUỘN DÂY ĐỒNG',
        title: 'Màng loa Beryllium Tinh khiết 50mm',
        description:
          'Màng loa beryllium biên dạng chữ W lắng đọng hơi vật lý đạt tốc độ đáp ứng siêu nhanh trên dải 5 Hz – 52 kHz với độ méo hài tổng dưới 0.04%.',
        spec: 'THD < 0.04% @ 1 kHz / 100 dB SPL',
        explodeAmount: 0.92,
        targetRotationY: -0.58,
        targetRotationX: 0.16
      },
      {
        index: '02',
        id: 'chamber',
        partLabel: 'BUỒNG TIÊU ÂM TITANIUM GRADE-5 CNC NGUYÊN KHỐI',
        title: 'Buồng Titanium Phay CNC Nguyên khối',
        description:
          'Tiện phay hơn 4 giờ từ phôi hợp kim Ti-6Al-4V Grade-5 nguyên khối nhằm triệt tiêu hoàn toàn rung chấn ký sinh mà vẫn duy trì trọng lượng lý tưởng.',
        spec: 'PHÔI TI-6AL-4V PHAY 5 TRỤC',
        explodeAmount: 0.65,
        targetRotationY: 0.45,
        targetRotationX: -0.12
      },
      {
        index: '03',
        id: 'waveguide',
        partLabel: 'VÒNG DẪN ÂM ANODIZED & LƯỚI KHÔNG GIAN MỞ',
        title: 'Ống dẫn Âm Không gian Đa trục',
        description:
          'Vòng vát mép mở rộng đặc trưng và lưới thép vi dệt giải phóng áp suất sóng ngược, mở ra không gian âm thanh 3D khoáng đạt, sống động.',
        spec: 'LUỒNG KHÍ TẦNG MỞ ĐA TRỤC',
        explodeAmount: 0.82,
        targetRotationY: 0.78,
        targetRotationX: 0.08
      },
      {
        index: '04',
        id: 'cushion',
        partLabel: 'ĐỆM MEMORY FOAM BỌC DA CỪU BẤT ĐỐI XỨNG',
        title: 'Đệm Kín Da Cừu Ý Khâu Thủ Công',
        description:
          'Lớp da cừu nguyên tấm thoáng khí ôm trọn mút tiêu âm hồi chậm mật độ kép, gắn khớp từ tính tiện lợi cho việc vệ sinh và đeo thoải mái dài lâu.',
        spec: 'KHỚP NGÀM TỪ TÍNH · TỔNG TRỌNG LƯỢNG 365G',
        explodeAmount: 1.0,
        targetRotationY: -0.82,
        targetRotationX: -0.06
      }
    ]
  };
})(window);
