/** Repository: thong ke cho Admin Dashboard */
import { getPool, sql } from '../config/database';

/**
 * Doanh thu THUC TE: chi cong cac giao dich thanh toan thanh cong (Payments.Status = 'SUCCESS')
 * cua don hang that, theo so tien khach da tra.
 *
 * Don hang MAU do script du lieu khoi tao (database/02_seed.sql) sinh san de minh hoa bieu do khong duoc tinh.
 * Script tao chung dau tien (OrderId 1..N) voi ma giao dich dang <PHUONG THUC>-TXN-xxxxxx (CARD-TXN-, BANK-TXN-;
 * ban seed cu: MOCK-TXN-), nen moi don co OrderId <= don mau cuoi cung deu la don mau.
 * Giao dich that co ma CARD-<thoi diem>-..., BANK-<thoi diem>-..., SBX... hoac ma tham chieu cua ngan hang / SePay.
 * Cac so lieu ban hang khac (don hang, ve da ban, ve theo loai, don gan day) dung cung tap don hang that
 * de khop voi doanh thu. Ky thong ke = @days ngay lich gan nhat, tinh ca hom nay (khop voi bieu do).
 */
export const statisticsRepository = {
  async overview(days: number) {
    const pool = await getPool();
    const r = await pool.request().input('days', sql.Int, days).query(`
      DECLARE @from DATETIME2 = CAST(DATEADD(DAY, 1 - @days, CAST(SYSDATETIME() AS DATE)) AS DATETIME2);

      DECLARE @lastSample INT = ISNULL((SELECT MAX(OrderId) FROM Payments
        WHERE TransactionCode LIKE '%-TXN-[0-9][0-9][0-9][0-9][0-9][0-9]'), 0);

      DECLARE @RealOrders TABLE (OrderId INT PRIMARY KEY, Status VARCHAR(20));
      INSERT INTO @RealOrders (OrderId, Status)
      SELECT o.OrderId, o.Status FROM Orders o WHERE o.OrderId > @lastSample;

      -- 0. Tong quan
      SELECT
        (SELECT COUNT(*) FROM Users WHERE Role = 'USER' AND Status <> 'DELETED') AS totalUsers,
        (SELECT COUNT(*) FROM Users WHERE Role = 'USER' AND Status <> 'DELETED' AND CreatedAt >= @from) AS newUsers,
        (SELECT COUNT(*) FROM Stations WHERE Status = 'ACTIVE') AS totalStations,
        (SELECT COUNT(*) FROM Routes WHERE Status = 'ACTIVE') AS totalRoutes,
        (SELECT COUNT(*) FROM Vehicles) AS totalVehicles,
        (SELECT COUNT(*) FROM Vehicles WHERE Status = 'ACTIVE') AS activeVehicles,
        (SELECT COUNT(*) FROM Trips) AS totalTrips,
        (SELECT COUNT(*) FROM TouristAttractions WHERE Status = 'ACTIVE') AS totalAttractions,
        (SELECT COUNT(*) FROM @RealOrders) AS totalOrders,
        (SELECT COUNT(*) FROM @RealOrders WHERE Status = 'PAID') AS paidOrders,
        (SELECT COUNT(*) FROM @RealOrders WHERE Status = 'PENDING') AS pendingOrders,
        (SELECT CAST(ISNULL(SUM(p.Amount), 0) AS FLOAT) FROM Payments p
          JOIN @RealOrders ro ON ro.OrderId = p.OrderId
          WHERE p.Status = 'SUCCESS') AS totalRevenue,
        (SELECT CAST(ISNULL(SUM(p.Amount), 0) AS FLOAT) FROM Payments p
          JOIN @RealOrders ro ON ro.OrderId = p.OrderId
          WHERE p.Status = 'SUCCESS' AND p.PaidAt >= @from) AS periodRevenue,
        (SELECT ISNULL(SUM(od.Quantity), 0) FROM OrderDetails od
          JOIN @RealOrders ro ON ro.OrderId = od.OrderId
          WHERE ro.Status = 'PAID') AS ticketsSold,
        (SELECT COUNT(*) FROM Tickets tk
          JOIN @RealOrders ro ON ro.OrderId = tk.OrderId
          WHERE tk.Status = 'ACTIVE' AND tk.ValidTo >= SYSDATETIME()) AS activeTickets,
        (SELECT COUNT(*) FROM TripHistories) AS totalTripSearches;

      -- 1. Doanh thu thuc te theo ngay
      SELECT CONVERT(VARCHAR(10), CAST(p.PaidAt AS DATE), 23) AS date,
             CAST(SUM(p.Amount) AS FLOAT) AS revenue, COUNT(*) AS payments
      FROM Payments p
      JOIN @RealOrders ro ON ro.OrderId = p.OrderId
      WHERE p.Status = 'SUCCESS' AND p.PaidAt >= @from
      GROUP BY CAST(p.PaidAt AS DATE)
      ORDER BY CAST(p.PaidAt AS DATE);

      -- 2. Ve ban theo loai ve: so ve va so tien khach da tra (don gia luc mua), chi don da thanh toan
      SELECT tt.TicketTypeId AS ticketTypeId, tt.Name AS name, tt.Type AS type, t.Name AS transportTypeName,
             CAST(ISNULL(SUM(paid.Quantity), 0) AS INT) AS ticketsSold,
             CAST(ISNULL(SUM(paid.Quantity * paid.UnitPrice), 0) AS FLOAT) AS revenue
      FROM TicketTypes tt
      JOIN TransportTypes t ON tt.TransportTypeId = t.TransportTypeId
      LEFT JOIN (
        SELECT od.TicketTypeId, od.Quantity, od.UnitPrice
        FROM OrderDetails od
        JOIN @RealOrders ro ON ro.OrderId = od.OrderId
        WHERE ro.Status = 'PAID'
      ) paid ON paid.TicketTypeId = tt.TicketTypeId
      GROUP BY tt.TicketTypeId, tt.Name, tt.Type, t.Name
      ORDER BY ticketsSold DESC, tt.TicketTypeId;

      -- 3. Trang thai ve
      SELECT tk.Status AS status, COUNT(*) AS total
      FROM Tickets tk
      JOIN @RealOrders ro ON ro.OrderId = tk.OrderId
      GROUP BY tk.Status;

      -- 4. Ha tang theo loai phuong tien
      SELECT t.TransportTypeId AS transportTypeId, t.Name AS name,
             (SELECT COUNT(*) FROM Stations s WHERE s.TransportTypeId = t.TransportTypeId AND s.Status = 'ACTIVE') AS stations,
             (SELECT COUNT(*) FROM Routes r WHERE r.TransportTypeId = t.TransportTypeId AND r.Status = 'ACTIVE') AS routes,
             (SELECT COUNT(*) FROM Vehicles v WHERE v.TransportTypeId = t.TransportTypeId) AS vehicles
      FROM TransportTypes t ORDER BY t.TransportTypeId;

      -- 5. Diem den duoc tim nhieu nhat
      SELECT TOP 5 Destination AS destination, COUNT(*) AS total
      FROM TripHistories GROUP BY Destination ORDER BY total DESC;

      -- 6. Don hang gan day
      SELECT TOP 5 o.OrderId AS orderId, u.FullName AS userName, CAST(o.TotalAmount AS FLOAT) AS totalAmount,
             o.Status AS status, o.CreatedAt AS createdAt
      FROM Orders o
      JOIN @RealOrders ro ON ro.OrderId = o.OrderId
      JOIN Users u ON o.UserId = u.UserId
      ORDER BY o.CreatedAt DESC;`);
    const s = r.recordsets as any[];
    return {
      overview: s[0][0],
      revenueByDay: s[1],
      ticketsByType: s[2],
      ticketsByStatus: s[3],
      transportSummary: s[4],
      topDestinations: s[5],
      recentOrders: s[6],
    };
  },
};
