/* =====================================================================
   18_sandbox_rag.sql - Thanh toan THU NGHIEM (sandbox) + kho tri thuc RAG cho AI
   Chay tren database DA CO du lieu (an toan khi chay lai). Backend cung tu chay cac lenh nay khi khoi dong.
   - Payments.SandboxScenario: kich ban giao dich the dang cho (OTP_OK, OTP_DECLINE, PROCESSING_OK, PROCESSING_FAIL)
   - Payments.OtpAttempts    : so lan nhap sai OTP (toi da 3)
   - KnowledgeChunks         : cac doan tri thuc (dia diem, tuyen, ve, huong dan) + vector embedding Gemini
   ===================================================================== */
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
GO
USE PublicTransportDBV2;
GO
IF COL_LENGTH('Payments', 'SandboxScenario') IS NULL ALTER TABLE Payments ADD SandboxScenario VARCHAR(30) NULL;
IF COL_LENGTH('Payments', 'OtpAttempts') IS NULL ALTER TABLE Payments ADD OtpAttempts INT NOT NULL CONSTRAINT DF_Payments_OtpAttempts DEFAULT 0;
GO
IF OBJECT_ID('KnowledgeChunks', 'U') IS NULL
CREATE TABLE KnowledgeChunks (
    ChunkKey    VARCHAR(120)  NOT NULL PRIMARY KEY,      -- vd. attraction:12:history:0, route:5, guide:payment:1
    SourceType  VARCHAR(20)   NOT NULL,                  -- ATTRACTION | ROUTE | TICKET | GUIDE
    SourceId    INT           NULL,
    Title       NVARCHAR(300) NOT NULL,
    Content     NVARCHAR(MAX) NOT NULL,
    ContentHash CHAR(64)      NOT NULL,                  -- noi dung doi -> tinh lai vector
    Model       VARCHAR(100)  NULL,
    Dimensions  INT           NULL,
    Vector      NVARCHAR(MAX) NULL,                      -- JSON mang so thuc (da chuan hoa)
    UpdatedAt   DATETIME2     NOT NULL DEFAULT SYSDATETIME()
);
GO
SELECT (SELECT COUNT(*) FROM KnowledgeChunks) AS KnowledgeChunks;
GO
