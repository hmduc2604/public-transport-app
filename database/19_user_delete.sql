/* =====================================================================
   19_user_delete.sql - Quan tri vien xoa nguoi dung
   Chay tren database DA CO du lieu (an toan khi chay lai). Backend cung tu chay lenh nay khi khoi dong.
   - Users.Status them gia tri DELETED: tai khoan da xoa nhung con don hang.
     Don hang, giao dich, ve duoc giu lai de doi soat doanh thu; ho ten, email, SDT, mat khau bi xoa
     (an danh hoa), khong dang nhap duoc, an khoi danh sach nguoi dung va thong ke.
   - Tai khoan chua co don hang thi bi xoa han (khong dung trang thai nay).
   ===================================================================== */
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
GO
USE PublicTransportDBV2;
GO
IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_Users_Status' AND definition NOT LIKE '%DELETED%')
    ALTER TABLE Users DROP CONSTRAINT CK_Users_Status;
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_Users_Status')
    ALTER TABLE Users ADD CONSTRAINT CK_Users_Status CHECK (Status IN ('ACTIVE', 'LOCKED', 'DELETED'));
GO
SELECT name, definition FROM sys.check_constraints WHERE name = 'CK_Users_Status';
GO
