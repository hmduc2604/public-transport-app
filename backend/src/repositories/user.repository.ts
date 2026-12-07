/** Repository: bang Users */
import { getPool, sql } from '../config/database';
import crypto from 'crypto';
import { ColumnMap, insertRow, updateRow, withTransaction } from '../utils/sqlHelpers';

export interface UserRow {
  userId: number;
  fullName: string;
  email: string;
  phone: string | null;
  role: 'USER' | 'ADMIN';
  status: 'ACTIVE' | 'LOCKED' | 'DELETED';
  createdAt: Date;
  updatedAt: Date | null;
  emailVerifiedAt?: Date | null;
  phoneVerifiedAt?: Date | null;
}

export interface UserWithPassword extends UserRow {
  passwordHash: string;
}

const SELECT_USER = `
  SELECT UserId AS userId, FullName AS fullName, Email AS email, Phone AS phone,
         Role AS role, Status AS status, CreatedAt AS createdAt, UpdatedAt AS updatedAt,
         EmailVerifiedAt AS emailVerifiedAt, PhoneVerifiedAt AS phoneVerifiedAt
  FROM Users`;

const COLUMNS: ColumnMap = {
  fullName: { column: 'FullName', type: sql.NVarChar(100) },
  email: { column: 'Email', type: sql.VarChar(150) },
  passwordHash: { column: 'PasswordHash', type: sql.VarChar(255) },
  phone: { column: 'Phone', type: sql.VarChar(20) },
  role: { column: 'Role', type: sql.VarChar(20) },
  status: { column: 'Status', type: sql.VarChar(20) },
  emailVerifiedAt: { column: 'EmailVerifiedAt', type: sql.DateTime2 },
  phoneVerifiedAt: { column: 'PhoneVerifiedAt', type: sql.DateTime2 },
};

export const userRepository = {
  async findByEmail(email: string): Promise<UserWithPassword | null> {
    const pool = await getPool();
    const r = await pool
      .request()
      .input('email', sql.VarChar(150), email)
      .query(
        `SELECT UserId AS userId, FullName AS fullName, Email AS email, Phone AS phone, Role AS role,
                Status AS status, CreatedAt AS createdAt, UpdatedAt AS updatedAt, PasswordHash AS passwordHash
         FROM Users WHERE Email = @email`,
      );
    return r.recordset[0] ?? null;
  },

  /** Dang nhap bang so dien thoai (Phone da chuan hoa 0xxxxxxxxx) */
  async findByPhone(phone: string): Promise<UserWithPassword | null> {
    const pool = await getPool();
    const r = await pool
      .request()
      .input('phone', sql.VarChar(20), phone)
      .query(
        `SELECT UserId AS userId, FullName AS fullName, Email AS email, Phone AS phone, Role AS role,
                Status AS status, CreatedAt AS createdAt, UpdatedAt AS updatedAt, PasswordHash AS passwordHash
         FROM Users WHERE Phone = @phone`,
      );
    return r.recordset[0] ?? null;
  },

  async findById(userId: number): Promise<UserRow | null> {
    const pool = await getPool();
    const r = await pool.request().input('id', sql.Int, userId).query(`${SELECT_USER} WHERE UserId = @id`);
    return r.recordset[0] ?? null;
  },

  async getPasswordHash(userId: number): Promise<string | null> {
    const pool = await getPool();
    const r = await pool
      .request()
      .input('id', sql.Int, userId)
      .query('SELECT PasswordHash AS passwordHash FROM Users WHERE UserId = @id');
    return r.recordset[0]?.passwordHash ?? null;
  },

  create(data: {
    fullName: string;
    email: string;
    passwordHash: string;
    phone?: string | null;
    role?: string;
    emailVerifiedAt?: Date | null;
    phoneVerifiedAt?: Date | null;
  }) {
    return insertRow('Users', 'UserId', COLUMNS, { role: 'USER', status: 'ACTIVE', ...data });
  },

  update(userId: number, data: Partial<Record<keyof typeof COLUMNS, any>>) {
    return updateRow('Users', 'UserId', userId, COLUMNS, data, ['UpdatedAt = SYSDATETIME()']);
  },

  /** Danh sach co tim kiem + loc + phan trang (Admin) */
  async list(opts: { search?: string; role?: string; status?: string; offset: number; pageSize: number }) {
    const pool = await getPool();
    const where: string[] = ['1 = 1'];
    const req = pool.request();
    if (opts.search) {
      where.push('(FullName LIKE @search OR Email LIKE @search OR Phone LIKE @search)');
      req.input('search', sql.NVarChar(200), `%${opts.search}%`);
    }
    if (opts.role) {
      where.push('Role = @role');
      req.input('role', sql.VarChar(20), opts.role);
    }
    if (opts.status) {
      where.push('Status = @status');
      req.input('status', sql.VarChar(20), opts.status);
    } else {
      // Tai khoan da xoa (an danh hoa) chi hien khi loc rieng trang thai DELETED
      where.push("Status <> 'DELETED'");
    }
    req.input('offset', sql.Int, opts.offset).input('pageSize', sql.Int, opts.pageSize);
    const r = await req.query(`
      SELECT COUNT(*) AS total FROM Users WHERE ${where.join(' AND ')};
      SELECT u.UserId AS userId, u.FullName AS fullName, u.Email AS email, u.Phone AS phone,
             u.Role AS role, u.Status AS status, u.CreatedAt AS createdAt, u.UpdatedAt AS updatedAt,
             (SELECT COUNT(*) FROM Orders o WHERE o.UserId = u.UserId AND o.Status = 'PAID') AS paidOrders,
             (SELECT COUNT(*) FROM Orders o WHERE o.UserId = u.UserId AND o.Status = 'PENDING') AS pendingOrders,
             (SELECT COUNT(*) FROM Tickets t JOIN Orders o ON o.OrderId = t.OrderId
               WHERE o.UserId = u.UserId AND t.Status = 'ACTIVE' AND t.ValidTo >= SYSDATETIME()) AS activeTickets
      FROM Users u WHERE ${where.join(' AND ')}
      ORDER BY u.UserId DESC
      OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY;`);
    const sets = r.recordsets as any[];
    return {
      total: sets[0][0].total as number,
      items: sets[1] as (UserRow & { paidOrders: number; pendingOrders: number; activeTickets: number })[],
    };
  },

  /**
   * Xoa tai khoan (Admin) trong 1 transaction:
   *  - Luon xoa du lieu ca nhan: lich su quan tam dia diem, lich su chuyen di, phien xac minh email.
   *  - Chua tung co don hang -> xoa han dong Users (REMOVED).
   *  - Da co don hang -> KHONG xoa don / giao dich (can cho doanh thu, doi soat) ma AN DANH HOA tai khoan:
   *    xoa ho ten, email, SDT, mat khau; Status = DELETED; huy don cho thanh toan + giao dich dang cho;
   *    huy ve con hieu luc (ANONYMIZED). Email, SDT duoc giai phong de dang ky lai.
   */
  async deleteAccount(userId: number) {
    return withTransaction(async (tx) => {
      const q = () => new sql.Request(tx).input('id', sql.Int, userId);
      const u = (
        await q().query(
          `SELECT UserId AS userId, Email AS email, Phone AS phone, Status AS status FROM Users WITH (UPDLOCK, ROWLOCK) WHERE UserId = @id`,
        )
      ).recordset[0] as { userId: number; email: string; phone: string | null; status: string } | undefined;
      if (!u || u.status === 'DELETED') return null;
      const orders = (await q().query('SELECT COUNT(*) AS n FROM Orders WHERE UserId = @id')).recordset[0].n as number;
      await q()
        .input('email', sql.VarChar(150), u.email)
        .input('phone', sql.VarChar(20), u.phone)
        .query(`DELETE FROM AttractionViews WHERE UserId = @id;
                DELETE FROM TripHistories WHERE UserId = @id;
                DELETE FROM VerificationCodes WHERE Destination = @email OR (@phone IS NOT NULL AND Destination = @phone);`);
      if (orders === 0) {
        await q().query('DELETE FROM Users WHERE UserId = @id');
        return { mode: 'REMOVED' as const, keptOrders: 0, cancelledOrders: 0, cancelledTickets: 0 };
      }
      const r = await q().query(`
        UPDATE p SET p.Status = 'CANCELLED', p.Note = N'Hủy do tài khoản bị xóa'
        FROM Payments p JOIN Orders o ON o.OrderId = p.OrderId
        WHERE o.UserId = @id AND p.Status = 'PENDING';
        UPDATE Orders SET Status = 'CANCELLED' WHERE UserId = @id AND Status = 'PENDING';
        SELECT @@ROWCOUNT AS cancelledOrders;
        UPDATE t SET t.Status = 'CANCELLED'
        FROM Tickets t JOIN Orders o ON o.OrderId = t.OrderId
        WHERE o.UserId = @id AND t.Status = 'ACTIVE';
        SELECT @@ROWCOUNT AS cancelledTickets;`);
      const sets = r.recordsets as any[];
      // Mat khau khong the dang nhap (khong phai bcrypt hop le) + email gia khong trung, khong gui duoc thu
      const unusable = '!deleted-' + crypto.randomBytes(16).toString('hex');
      await q()
        .input('email', sql.VarChar(150), `deleted-${userId}-${crypto.randomBytes(3).toString('hex')}@hanoigo.invalid`)
        .input('hash', sql.VarChar(255), unusable)
        .query(`UPDATE Users SET FullName = N'Người dùng đã xóa', Email = @email, Phone = NULL, PasswordHash = @hash,
                  Status = 'DELETED', EmailVerifiedAt = NULL, PhoneVerifiedAt = NULL, UpdatedAt = SYSDATETIME()
                WHERE UserId = @id`);
      return {
        mode: 'ANONYMIZED' as const,
        keptOrders: orders,
        cancelledOrders: sets[0]?.[0]?.cancelledOrders ?? 0,
        cancelledTickets: sets[1]?.[0]?.cancelledTickets ?? 0,
      };
    });
  },
};
