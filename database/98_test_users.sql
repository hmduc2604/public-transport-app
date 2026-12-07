/* =====================================================================
   98_test_users.sql - 2 tai khoan THU cho phan test "quan tri vien xoa nguoi dung" trong api-test.js
   - xoa-test-1@example.com: chua co don hang          -> test xoa han (REMOVED)
   - xoa-test-2@example.com: test tu mua ve roi bi xoa -> test an danh hoa (ANONYMIZED), don hang duoc giu lai
   - Mat khau 123456 (bcrypt). UserId duoc ghi vao bang ApiTestUsers de 99_cleanup_test_data.sql xoa sach
     sau khi test (tai khoan da an danh hoa thi email da doi, khong tim theo email duoc nua).
   api-test.bat tu chay file nay truoc khi test (khi dung SQL Server trong Docker).
   ===================================================================== */
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
SET NOCOUNT ON;
GO
USE PublicTransportDBV2;
GO
-- Lan chay truoc bi ngat giua chung (chua kip don) -> xoa tai khoan thu con sot lai
DECLARE @u TABLE (UserId INT PRIMARY KEY);
IF OBJECT_ID('ApiTestUsers', 'U') IS NOT NULL INSERT @u SELECT UserId FROM ApiTestUsers;
INSERT @u SELECT UserId FROM Users
WHERE Email IN ('xoa-test-1@example.com', 'xoa-test-2@example.com') AND UserId NOT IN (SELECT UserId FROM @u);
DECLARE @n INT;
BEGIN TRANSACTION;
DELETE t FROM Tickets t JOIN Orders o ON o.OrderId = t.OrderId WHERE o.UserId IN (SELECT UserId FROM @u);
DELETE p FROM Payments p JOIN Orders o ON o.OrderId = p.OrderId WHERE o.UserId IN (SELECT UserId FROM @u);
DELETE d FROM OrderDetails d JOIN Orders o ON o.OrderId = d.OrderId WHERE o.UserId IN (SELECT UserId FROM @u);
DELETE FROM Orders WHERE UserId IN (SELECT UserId FROM @u);
DELETE FROM TripHistories WHERE UserId IN (SELECT UserId FROM @u);
DELETE FROM AttractionViews WHERE UserId IN (SELECT UserId FROM @u);
DELETE FROM Users WHERE UserId IN (SELECT UserId FROM @u);
SET @n = @@ROWCOUNT;
IF OBJECT_ID('ApiTestUsers', 'U') IS NOT NULL DROP TABLE ApiTestUsers;
COMMIT;
GO
CREATE TABLE ApiTestUsers (UserId INT NOT NULL PRIMARY KEY);
INSERT INTO Users (FullName, Email, PasswordHash, Role, Status, EmailVerifiedAt)
OUTPUT inserted.UserId INTO ApiTestUsers (UserId)
VALUES (N'Tài khoản thử xóa 1', 'xoa-test-1@example.com', '$2a$10$1X7CnAl19294jv156cch2ua.leNuG7XH4U844NPUgdyWTxBTBmCdW', 'USER', 'ACTIVE', SYSDATETIME()),
       (N'Tài khoản thử xóa 2', 'xoa-test-2@example.com', '$2a$10$1X7CnAl19294jv156cch2ua.leNuG7XH4U844NPUgdyWTxBTBmCdW', 'USER', 'ACTIVE', SYSDATETIME());
PRINT 'Da tao 2 tai khoan thu cho test xoa nguoi dung: xoa-test-1@example.com, xoa-test-2@example.com';
GO
