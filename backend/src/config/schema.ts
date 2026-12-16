/**
 * Tu nang cap cau truc database khi backend khoi dong (an toan khi chay lai nhieu lan).
 * Giup database cu (tao truoc khi co cac chuc nang moi) chay duoc ngay ma khong can reset.
 * Noi dung giong database/18_sandbox_rag.sql va 19_user_delete.sql.
 */
import { getPool } from './database';

const STATEMENTS = [
  // Xoa nguoi dung (an danh hoa khi da co don hang): them trang thai DELETED cho Users
  `IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_Users_Status' AND definition NOT LIKE '%DELETED%')
     ALTER TABLE Users DROP CONSTRAINT CK_Users_Status;
   IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_Users_Status')
     ALTER TABLE Users ADD CONSTRAINT CK_Users_Status CHECK (Status IN ('ACTIVE', 'LOCKED', 'DELETED'))`,
  // Thanh toan thu nghiem: kich ban giao dich the dang cho (OTP / ngan hang xu ly) + so lan nhap sai OTP
  `IF COL_LENGTH('Payments', 'SandboxScenario') IS NULL ALTER TABLE Payments ADD SandboxScenario VARCHAR(30) NULL`,
  `IF COL_LENGTH('Payments', 'OtpAttempts') IS NULL ALTER TABLE Payments ADD OtpAttempts INT NOT NULL CONSTRAINT DF_Payments_OtpAttempts DEFAULT 0`,
  // RAG: kho tri thuc chia doan + vector embedding (cache theo ContentHash)
  `IF OBJECT_ID('KnowledgeChunks', 'U') IS NULL
   CREATE TABLE KnowledgeChunks (
     ChunkKey    VARCHAR(120)  NOT NULL PRIMARY KEY,
     SourceType  VARCHAR(20)   NOT NULL,
     SourceId    INT           NULL,
     Title       NVARCHAR(300) NOT NULL,
     Content     NVARCHAR(MAX) NOT NULL,
     ContentHash CHAR(64)      NOT NULL,
     Model       VARCHAR(100)  NULL,
     Dimensions  INT           NULL,
     Vector      NVARCHAR(MAX) NULL,
     UpdatedAt   DATETIME2     NOT NULL DEFAULT SYSDATETIME()
   )`,
];

export async function ensureSchema(): Promise<void> {
  const pool = await getPool();
  for (const q of STATEMENTS) {
    try {
      await pool.request().query(q);
    } catch (e: any) {
      console.error(`[Schema] Lỗi nâng cấp database: ${e?.message ?? e}`);
    }
  }
}
