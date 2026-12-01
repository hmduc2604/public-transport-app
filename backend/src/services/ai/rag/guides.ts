/**
 * Tai lieu huong dan su dung HanoiGo dua vao kho tri thuc RAG (viet theo dung cach he thong dang chay).
 * Moi muc = 1 doan tri thuc. So lieu thay doi theo du lieu (gia ve, tuyen...) KHONG ghi o day
 * ma lay truc tiep tu database (xem knowledgeSources.ts).
 */
export interface GuideDoc {
  slug: string;
  title: string;
  sections: { heading: string; text: string }[];
}

export const GUIDES: GuideDoc[] = [
  {
    slug: 'buy-ticket',
    title: 'Hướng dẫn mua vé điện tử trên HanoiGo',
    sections: [
      {
        heading: 'Các bước mua vé',
        text:
          'Vào mục Mua vé, chọn loại vé (vé lượt hoặc vé tháng của xe buýt, Metro, xe đạp công cộng, xe điện công cộng) và số lượng, rồi bấm đặt mua. ' +
          'Hệ thống tạo đơn hàng ở trạng thái chờ thanh toán. Khách chọn thanh toán bằng thẻ ngân hàng hoặc chuyển khoản qua mã QR. ' +
          'Khi thanh toán thành công, vé điện tử kèm mã QR được phát hành ngay và nằm trong mục Vé của tôi. Cần đăng nhập để mua vé.',
      },
      {
        heading: 'Hiệu lực và trạng thái vé',
        text:
          'Vé bắt đầu có hiệu lực từ lúc được phát hành và hết hiệu lực sau thời hạn của loại vé (vé lượt tính theo phút, vé tháng 30 ngày). ' +
          'Trạng thái vé: ACTIVE (còn hiệu lực), USED (đã dùng, đã soát), EXPIRED (hết hạn), CANCELLED (đã hủy). ' +
          'Khi lên xe hoặc qua cổng, đưa mã QR trong mục Vé của tôi cho nhân viên soát vé quét.',
      },
      {
        heading: 'Vé tháng và tìm đường',
        text:
          'Người dùng đang có vé tháng còn hạn của một loại phương tiện thì khi tìm đường, các chặng đi bằng phương tiện đó được tính 0đ phải trả. ' +
          'Tính năng Tư vấn chọn vé so sánh chi phí vé lượt và vé tháng theo thói quen đi lại (hoặc theo vé đã mua 30 ngày qua) để gợi ý loại vé tiết kiệm.',
      },
    ],
  },
  {
    slug: 'card-payment',
    title: 'Thanh toán bằng thẻ ngân hàng',
    sections: [
      {
        heading: 'Loại thẻ hỗ trợ',
        text:
          'Thẻ quốc tế Visa, Mastercard, JCB, American Express: nhập số thẻ, tên in trên thẻ (chữ in hoa không dấu), ngày hết hạn MM/YY và mã CVV (AMEX 4 số, thẻ khác 3 số). ' +
          'Thẻ ATM nội địa NAPAS: số thẻ 16 hoặc 19 số bắt đầu bằng 9704, chọn ngân hàng phát hành và nhập ngày phát hành. ' +
          'HanoiGo không lưu số thẻ đầy đủ và CVV, chỉ lưu hãng thẻ và 4 số cuối.',
      },
      {
        heading: 'Xác thực OTP và giao dịch chờ xử lý',
        text:
          'Một số thẻ yêu cầu xác thực 3-D Secure: ngân hàng gửi mã OTP 6 số, khách nhập trong vòng 5 phút, sai tối đa 3 lần thì giao dịch bị hủy. ' +
          'Có giao dịch ngân hàng xử lý chậm: giao dịch ở trạng thái chờ, trang thanh toán tự cập nhật khi ngân hàng trả kết quả. ' +
          'Vé chỉ phát hành khi giao dịch thành công. Giao dịch bị từ chối hoặc hủy thì khách không bị trừ tiền và có thể thử thẻ khác.',
      },
      {
        heading: 'Cổng thẻ thử nghiệm',
        text:
          'Cổng thanh toán thẻ của HanoiGo là cổng mô phỏng, không trừ tiền thật. Ở chế độ thử nghiệm, trang thanh toán có bảng thẻ thử nghiệm: ' +
          'mỗi số thẻ cho ra một trạng thái (thành công ngay, cần OTP, chờ ngân hàng xử lý, bị từ chối do số dư, thẻ hết hạn, sai CVV, thẻ bị báo mất, lỗi cổng, vượt hạn mức, chưa đăng ký thanh toán trực tuyến).',
      },
    ],
  },
  {
    slug: 'bank-transfer',
    title: 'Thanh toán chuyển khoản qua mã QR (VietQR)',
    sections: [
      {
        heading: 'Cách chuyển khoản',
        text:
          'Chọn Chuyển khoản QR: hệ thống tạo mã VietQR (Napas 247) chứa sẵn số tài khoản nhận, số tiền và nội dung chuyển khoản riêng của đơn (dạng HNG + mã đơn + 4 chữ cái). ' +
          'Mở app ngân hàng bất kỳ, quét mã QR và chuyển. Nếu chuyển thủ công phải nhập đúng số tiền và giữ nguyên nội dung để hệ thống nhận ra đơn. ' +
          'Mã QR có thời hạn (mặc định 30 phút, quản trị viên có thể đổi).',
      },
      {
        heading: 'Xác nhận tiền về và phát hành vé',
        text:
          'Sau khi chuyển, bấm "Tôi đã chuyển khoản": giao dịch vẫn ở trạng thái chờ. Vé chỉ được phát hành khi tiền thực sự về tài khoản: ' +
          'webhook ngân hàng (SePay) tự xác nhận khi khớp nội dung và đủ số tiền, hoặc quản trị viên đối soát sao kê rồi bấm xác nhận. ' +
          'Chuyển thiếu tiền thì vé chưa phát hành, giao dịch được ghi chú để đối soát. Ghi sai nội dung thì hệ thống không tự khớp được, cần quản trị viên xác nhận thủ công.',
      },
      {
        heading: 'Mã QR hết hạn',
        text:
          'Mã hết hạn mà khách chưa bấm "Tôi đã chuyển khoản" thì giao dịch chuyển sang hết hạn. Nếu chưa chuyển tiền, tạo mã QR mới để tiếp tục. ' +
          'Nếu đã chuyển tiền với nội dung của mã cũ thì không chuyển lại: tiền về trễ vẫn được ghi nhận khi đơn còn chờ thanh toán, hoặc liên hệ hỗ trợ để đối soát. ' +
          'Ngân hàng báo trùng một giao dịch nhiều lần thì vé chỉ phát hành một lần.',
      },
    ],
  },
  {
    slug: 'payment-status',
    title: 'Trạng thái đơn hàng và giao dịch thanh toán',
    sections: [
      {
        heading: 'Ý nghĩa các trạng thái',
        text:
          'Đơn hàng: PENDING (chờ thanh toán), PAID (đã thanh toán, đã có vé), CANCELLED (đã hủy). ' +
          'Giao dịch: PENDING (đang chờ: chờ tiền về, chờ OTP hoặc chờ ngân hàng xử lý), SUCCESS (thành công, vé đã phát hành), ' +
          'FAILED (thất bại: bị từ chối, sai OTP quá số lần, quản trị viên từ chối chuyển khoản), EXPIRED (hết hạn: mã QR hoặc thời gian nhập OTP), CANCELLED (đã hủy: khách hủy, hoặc đơn đã được trả bằng giao dịch khác). ' +
          'Một đơn chỉ được thanh toán một lần; khi một giao dịch thành công, các giao dịch đang chờ khác của đơn tự hủy.',
      },
    ],
  },
  {
    slug: 'routing',
    title: 'Tìm đường kết hợp nhiều phương tiện',
    sections: [
      {
        heading: 'Cách tìm đường',
        text:
          'Trang Tìm đường nhận điểm đi và điểm đến là địa điểm tham quan, trạm/ga hoặc một điểm trên bản đồ, cùng giờ khởi hành. ' +
          'Hệ thống dùng thuật toán Dijkstra trên đồ thị gồm xe buýt, Metro, xe đạp công cộng, xe điện công cộng và đi bộ, rồi đưa ra nhiều phương án. ' +
          'Bốn tiêu chí: Nhanh nhất, Rẻ nhất, Ít đi bộ, Ít chuyển tuyến. Mỗi phương án cho biết tổng thời gian, chi phí, quãng đi bộ, số lần chuyển và từng bước lên/xuống xe.',
      },
      {
        heading: 'Đường đi và giờ xe',
        text:
          'Đường đi bộ, xe đạp, xe buýt được vẽ theo đường phố thật (OSRM trên dữ liệu OpenStreetMap); Metro vẽ theo đường ray thật. ' +
          'Mỗi chặng đi xe có thời gian chờ ước tính và các giờ xe sắp tới tại trạm lên. Lịch chạy từng chuyến là dữ liệu mô phỏng.',
      },
    ],
  },
  {
    slug: 'ai-features',
    title: 'Các chức năng AI của HanoiGo',
    sections: [
      {
        heading: 'Trợ lý AI',
        text:
          'Trợ lý AI (Google Gemini) hiểu câu hỏi tiếng Việt tự nhiên: tìm đường, lập lịch trình nhiều điểm, gợi ý địa điểm theo sở thích, hỏi giờ mở cửa, giá vé, tư vấn vé tháng hay vé lượt. ' +
          'Mọi lộ trình, thời gian, giá vé đều lấy từ công cụ và dữ liệu của hệ thống; thông tin mô tả được truy xuất từ kho tri thức (RAG) và có ghi nguồn. Cần đăng nhập để dùng trợ lý.',
      },
      {
        heading: 'Kiểm tra và tối ưu lịch trình',
        text:
          'Chức năng Kiểm tra lịch trình nhận lịch trình viết tự do hoặc danh sách điểm kèm giờ. Hệ thống tính lộ trình thật giữa các điểm, kiểm tra giờ mở cửa, ngày nghỉ, kịp giờ hẹn, thời gian tham quan, quãng đi bộ, giờ ăn trưa, hoàng hôn, chuyến xe cuối ngày, ' +
          'chấm điểm hợp lý từ 0 đến 100, tìm thứ tự đi tốt hơn (bài toán người du lịch có khung giờ) và AI viết nhận xét.',
      },
    ],
  },
  {
    slug: 'data-limits',
    title: 'Nguồn dữ liệu và giới hạn của HanoiGo',
    sections: [
      {
        heading: 'Nguồn dữ liệu',
        text:
          'Bản đồ nền, điểm dừng xe buýt, đường ray Metro lấy từ OpenStreetMap; vị trí các ga Metro theo metrohanoi.vn; đường đi bộ, xe đạp, xe buýt tính bằng OSRM trên dữ liệu OpenStreetMap; giá vé xe buýt 7.000đ theo bảng giá phổ biến.',
      },
      {
        heading: 'Giới hạn',
        text:
          'Lịch chạy từng chuyến và giá Metro theo quãng là dữ liệu mô phỏng. Chưa có vị trí xe theo thời gian thực. Thanh toán thẻ là cổng thử nghiệm, không trừ tiền thật. ' +
          'Giờ mở cửa các di tích có thể thay đổi theo mùa (tháng 4 và tháng 10 là giao mùa) và dịp lễ, nên kiểm tra lại trước khi đi.',
      },
    ],
  },
];
