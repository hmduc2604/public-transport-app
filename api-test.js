// Test toan luong API tren backend dang chay (node api-test.js)
const B = 'http://localhost:5000/api/v1';
let pass = 0, fail = 0;
async function call(method, path, body, token) {
  const r = await fetch(B + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => null);
  return { status: r.status, j };
}
// Dia diem chua co anh bo suu tap (hien chua co dia diem nao)
const NO_FREE_PHOTOS = [];
// Dia diem chi tim duoc it anh giay phep tu do tren Wikimedia Commons: so anh bo suu tap toi thieu
const FEW_PHOTOS = { 'Phố sách Đinh Lễ': 4, 'Công viên nước Hồ Tây': 2, 'Rạp xiếc Trung ương': 1 };
// Goi AI (Gemini ban mien phi gioi han so yeu cau / phut): gap 429 / 503 / 504 thi doi 20 giay roi thu lai (toi da 2 lan)
async function aiCall(method, path, body, token) {
  let r = await call(method, path, body, token);
  for (let i = 0; i < 2 && [429, 503, 504].includes(r.status); i++) {
    console.log(`      (Gemini ${r.status} - doi 20 giay roi thu lai)`);
    await new Promise((ok) => setTimeout(ok, 20000));
    r = await call(method, path, body, token);
  }
  return r;
}
function check(name, cond, info = '') { cond ? pass++ : fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name} ${info}`); }
(async () => {
  const SUF = Date.now().toString(36).toUpperCase(); // ma test khong trung giua cac lan chay
  let r = await call('POST', '/auth/login', { email: 'an@example.com', password: '123456' });
  check('login user', r.status === 200 && r.j.data.token, r.status);
  const tok = r.j?.data?.token;
  // Token rieng de xem chi tiet / tim duong / kiem tra lich trinh (cac API nay BAT BUOC dang nhap)
  // -> dung tai khoan quan tri de khong lam lech lich su quan tam (goi y ca nhan hoa) cua an@
  const vt = (await call('POST', '/auth/login', { email: 'admin@example.com', password: '123456' })).j?.data?.token;
  r = await call('POST', '/auth/login', { email: 'an@example.com', password: 'sai' });
  check('login sai mat khau -> 401', r.status === 401, r.j?.errorCode);
  r = await call('POST', '/auth/login', { identifier: '0901000001', password: '123456' });
  check('login bang so dien thoai', r.status === 200 && r.j.data.user.email === 'an@example.com', r.status);
  r = await call('GET', '/auth/verification-channels');
  check('kenh xac minh: chi con email', r.status === 200 && 'email' in r.j.data && !('sms' in r.j.data), JSON.stringify(r.j?.data));
  r = await call('POST', '/auth/register', { fullName: 'Test', email: 'an@example.com', phone: '0911222333', password: '123456', channel: 'EMAIL' });
  check('dang ky email trung -> 409', r.status === 409 && r.j.errorCode === 'EMAIL_EXISTS', r.j?.errorCode);
  r = await call('POST', '/auth/register', { fullName: 'Test', email: 'moi@example.com', phone: '0901000002', password: '123456' });
  check('dang ky SDT trung -> 409', r.status === 409 && r.j.errorCode === 'PHONE_EXISTS', r.j?.errorCode);
  r = await call('POST', '/auth/register', { fullName: 'Test', email: 'moi@example.com', phone: '0911222444', password: '123456', channel: 'SMS' });
  check('dang ky qua SMS da bo -> 400', r.status === 400, r.j?.errorCode);
  // Dia chi that (so nha OpenStreetMap trong RAM, khong goi dich vu ngoai)
  r = await call('GET', '/geocode/stats');
  check('so nha OSM da nap (> 20.000)', r.status === 200 && r.j.data.count > 20000, r.j?.data?.count);
  r = await call('GET', '/geocode/suggest?q=' + encodeURIComponent('20 thuy khue'));
  check('goi y 20 Thuy Khue: dung so nha, phuong Tay Ho', r.status === 200 && r.j.data[0]?.precision === 'exact' && /Thụy Khuê/.test(r.j.data[0].name) && /Tây Hồ/.test(r.j.data[0].detail), JSON.stringify(r.j?.data?.[0]));
  r = await call('GET', '/geocode/search?q=' + encodeURIComponent('33 Trích Sài'));
  { const a = r.j?.data?.[0]; check('33 Trich Sai: noi suy giua 2 so nha gan nhat', r.status === 200 && a?.precision === 'interpolated' && Math.abs(a.latitude - 21.0453) < 0.002 && Math.abs(a.longitude - 105.8159) < 0.002, JSON.stringify(a)); }
  r = await call('POST', '/auth/register/verify', { verificationId: 'khong-ton-tai', code: '123456' });
  check('xac nhan ma phien khong ton tai -> 404', r.status === 404, r.j?.errorCode);
  r = await call('GET', '/users/me', null, tok); check('users/me', r.status === 200, r.j?.data?.fullName);
  r = await call('GET', '/stations'); check('stations (453 bus + 20 metro + 49 xe dap + 49 xe dien)', r.j?.data?.length === 571, r.j?.data?.length);
  r = await call('GET', '/stations/nearby?lat=21.0285&lng=105.8542&radius=1'); check('stations/nearby', r.status === 200 && r.j.data.length > 0, r.j?.data?.length);
  r = await call('GET', '/stations/1'); check('station detail', r.status === 200 && r.j.data.routes.length > 0, `routes=${r.j?.data?.routes?.length}`);
  r = await call('GET', '/routes/1'); check('route detail (tuyen 23: 34 diem dung)', r.status === 200 && r.j.data.stations.length === 34, r.j?.data?.stations?.length);
  r = await call('GET', '/routes/1/trips?upcoming=true'); check('route trips', r.status === 200, `trips=${r.j?.data?.length}`);
  r = await call('GET', '/attractions?category=' + encodeURIComponent('Bảo tàng')); check('attractions filter (10 bao tang)', r.j?.data?.length === 10, r.j?.data?.length);
  r = await call('GET', '/attractions/11'); check('chi tiet dia diem can dang nhap -> 401', r.status === 401, r.j?.errorCode);
  r = await call('GET', '/attractions/11', null, vt); check('attraction detail', r.status === 200 && Array.isArray(r.j.data.highlights), r.j?.data?.name);
  { // Trang chi tiet: thong tin nhanh, moc lich su, tuyen dung tai tram gan, dia diem lan can
    const d = r.j?.data;
    check('chi tiet: thong tin nhanh + moc lich su', d?.facts?.length >= 3 && d.facts.every((f) => f.label && f.value) && d?.timeline?.length >= 2 && d.timeline.every((t) => t.year && t.event), `facts=${d?.facts?.length} timeline=${d?.timeline?.length}`);
    const na = d?.nearbyAttractions ?? [];
    check('chi tiet: toi da 4 dia diem lan can trong 3 km, gan nhat truoc', na.length > 0 && na.length <= 4 && na.every((n, i) => n.attractionId !== 11 && n.distanceMeters <= 3000 && n.walkingMinutes >= 1 && (i === 0 || na[i - 1].distanceMeters <= n.distanceMeters)), na.map((n) => `${n.name} ${n.distanceMeters}m`).join(', '));
    check('chi tiet: tram gan kem cac tuyen dung tai tram', d?.nearbyStations?.length > 0 && d.nearbyStations.every((s) => Array.isArray(s.routes)) && d.nearbyStations.some((s) => s.routes.length > 0), d?.nearbyStations?.map((s) => `${s.stationName}[${s.routes.map((x) => x.routeCode).join(' ')}]`).join(', '));
    // Du lieu day du: ca 50 dia diem deu co anh dai dien, >= 4 thong tin nhanh, >= 2 moc lich su, toa do + tram gan;
    // co bo suu tap anh thi >= 5 anh (tru vai dia diem it / chua co anh giay phep tu do)
    r = await call('GET', '/attractions');
    const thin = [];
    for (const it of r.j?.data ?? []) {
      const x = (await call('GET', `/attractions/${it.attractionId}`, null, vt)).j?.data;
      const okImages = x?.images?.length >= (FEW_PHOTOS[it.name] ?? 5) || (x?.images?.length === 0 && NO_FREE_PHOTOS.includes(it.name));
      if (!(x?.imageUrl && x?.facts?.length >= 4 && x?.timeline?.length >= 2 && okImages && x?.nearbyStations?.length > 0)) thin.push(`${it.name} hero=${x?.imageUrl ? 1 : 0} f=${x?.facts?.length} t=${x?.timeline?.length} i=${x?.images?.length} st=${x?.nearbyStations?.length}`);
    }
    check('50 dia diem: du anh dai dien, thong tin nhanh, moc lich su, anh, tram gan', (r.j?.data?.length ?? 0) === 50 && thin.length === 0, thin.join('; ') || `${r.j?.data?.length} dia diem`);
  }
  r = await call('GET', '/attractions/recommend?categories=' + encodeURIComponent('Di tích') + '&lat=21.0285&lng=105.8542'); check('recommend', r.status === 200, r.j?.data?.[0]?.name);
  for (const pref of ['FASTEST', 'CHEAPEST', 'LEAST_WALKING', 'FEWEST_TRANSFERS']) {
    r = await call('POST', '/routing/search', { origin: { attractionId: 6 }, destination: { attractionId: 16 }, preference: pref, departureTime: '08:00' }, tok);
    check('routing ' + pref, r.status === 200 && r.j.data.routes.length > 0, r.j?.data?.routes?.map((x) => `${x.summary} ${x.totalDuration}' ${x.totalFare}d`).join(' | '));
  }
  r = await call('POST', '/routing/search', { origin: { latitude: 21.0285, longitude: 105.8542 }, destination: { stationId: 457 }, preference: 'FASTEST' });
  check('tim duong can dang nhap -> 401', r.status === 401, r.j?.errorCode);
  r = await call('POST', '/routing/search', { origin: { latitude: 21.0285, longitude: 105.8542 }, destination: { stationId: 457 }, preference: 'FASTEST' }, vt);
  check('routing toa do -> Ga Metro Lang', r.status === 200, r.j?.data?.routes?.[0]?.summary);
  // Metro ve theo duong ray that (OpenStreetMap), khong noi thang giua cac ga
  {
    const st = (await call('GET', '/stations')).j?.data ?? [];
    const sid = (code) => st.find((s) => s.stationCode === code)?.stationId;
    for (const [from, to] of [['METRO2A-01', 'METRO2A-09'], ['METRO3-01', 'METRO3-08']]) {
      r = await call('POST', '/routing/search', { origin: { stationId: sid(from) }, destination: { stationId: sid(to) }, preference: 'FASTEST', departureTime: '09:00' }, vt);
      const m = r.j?.data?.routes?.flatMap((x) => x.steps).find((s) => s.mode === 'METRO');
      check(`metro ${from} -> ${to} ve theo duong ray (nhieu diem hon so ga)`, r.status === 200 && !!m && m.path.length > (m.stops?.length ?? 0) * 5,
        m ? `${m.routeCode}: ${m.stops?.length} ga, ${m.path.length} diem ve` : r.j?.message);
      if (from === 'METRO2A-01') {
        const day = r.j?.data?.routes ?? [];
        check('tim duong 09:00: khong chang nao bi danh dau het chuyen', r.status === 200 && day.every((x) => x.steps.every((s) => !s.serviceEnded)));
      }
    }
    // Khoi hanh muon (Metro 2A chuyen cuoi 22:30): chang het chuyen duoc danh dau va xep sau phuong an con chuyen
    r = await call('POST', '/routing/search', { origin: { stationId: sid('METRO2A-01') }, destination: { stationId: sid('METRO2A-09') }, preference: 'FASTEST', departureTime: '23:15' }, vt);
    {
      const rs = r.j?.data?.routes ?? [];
      const ended = (x) => x.steps.some((s) => s.serviceEnded);
      const steps = rs.flatMap((x) => x.steps);
      const consistent = steps.every((s) => !(s.routeId && Array.isArray(s.nextDepartures) && s.nextDepartures.length === 0) || s.serviceEnded);
      const metroFlagged = steps.filter((s) => s.mode === 'METRO').every((s) => s.serviceEnded);
      const order = !rs.some((x) => !ended(x)) || !ended(rs[0]);
      check('tim duong 23:15 (sau chuyen cuoi): chang het chuyen duoc danh dau, phuong an con chuyen xep truoc', r.status === 200 && rs.length > 0 && consistent && metroFlagged && order,
        rs.map((x) => `${x.summary}${ended(x) ? ' [het chuyen]' : ''}`).join(' | '));
    }
  }
  r = await call('GET', '/ticket-types'); check('ticket-types', r.j?.data?.length === 6);
  r = await call('POST', '/orders', { items: [{ ticketTypeId: 1, quantity: 2 }, { ticketTypeId: 5, quantity: 1 }] }, tok);
  check('create order (2 x 7000 + 5000)', r.status === 201 && r.j.data.totalAmount === 19000, r.j?.data?.totalAmount);
  const orderId = r.j?.data?.orderId;
  // ---- Thanh toan THE (cong mo phong) ----
  r = await call('GET', '/payments/methods'); check('payment methods (the + chuyen khoan, ' + (r.j?.data?.banks?.length) + ' ngan hang)', r.status === 200 && r.j.data.card.enabled && r.j.data.banks.length >= 10);
  const intl = (num, extra = {}) => ({ orderId, cardKind: 'INTERNATIONAL', cardNumber: num, cardHolder: 'NGUYEN VAN AN', expiry: '12/30', cvv: '123', ...extra });
  r = await call('POST', '/payments', { orderId, method: 'MOCK' }, tok); check('API MOCK cu da bo -> 404', r.status === 404, r.j?.errorCode);
  r = await call('POST', '/payments/card', intl('4242424242424241'), tok); check('so the sai Luhn -> 400', r.status === 400 && r.j.errorCode === 'CARD_INVALID' && !!r.j.details.cardNumber, JSON.stringify(r.j?.details));
  r = await call('POST', '/payments/card', intl('4242424242424242', { expiry: '01/20', cvv: '1' }), tok); check('the het han + CVV sai -> 400', r.status === 400 && !!r.j.details.expiry && !!r.j.details.cvv);
  r = await call('POST', '/payments/card', intl('4000000000000002'), tok); check('the bi tu choi -> FAILED', r.status === 200 && r.j.data.status === 'FAILED' && r.j.data.ticketIds.length === 0, r.j?.data?.message);
  r = await call('POST', '/payments/card', intl('4242 4242 4242 4242'), tok); check('the Visa -> SUCCESS, 3 ve', r.status === 201 && r.j.data.ticketIds.length === 3 && r.j.data.cardLast4 === '4242', r.j?.data?.cardBrand);
  const ticketId = r.j?.data?.ticketIds?.[0];
  r = await call('POST', '/payments/card', intl('4242424242424242'), tok); check('thanh toan lai -> 409', r.status === 409, r.j?.errorCode);
  r = await call('GET', `/orders/${orderId}`, null, tok); check('chi luu 4 so cuoi the', r.j?.data?.payments?.every((p) => !JSON.stringify(p).includes('4242424242424242')) && r.j.data.payments[0].cardLast4 === '4242');
  // ---- Chuyen khoan QR: PENDING cho toi khi tien ve ----
  r = await call('POST', '/auth/login', { email: 'admin@example.com', password: '123456' }); const adm = r.j?.data?.token;
  r = await call('GET', '/admin/payment-settings', null, adm); const hadAccount = !!r.j?.data?.accountNo;
  if (!hadAccount) { r = await call('PUT', '/admin/payment-settings', { bankBin: '970423', accountNo: '0123456789', accountName: 'Nguyễn Văn Test', transferExpiryMinutes: 30 }, adm);
    check('admin cai tai khoan nhan (ten -> in hoa khong dau)', r.status === 200 && r.j.data.accountName === 'NGUYEN VAN TEST', r.j?.data?.bankName); }
  r = await call('PUT', '/admin/payment-settings', { bankBin: '999999', accountNo: '1', accountName: 'X' }, adm); check('cai dat sai -> 400', r.status === 400);
  r = await call('POST', '/orders', { items: [{ ticketTypeId: 1, quantity: 1 }] }, tok); const o2 = r.j?.data?.orderId;
  r = await call('POST', '/payments/bank-transfer', { orderId: o2 }, tok); const tr = r.j?.data;
  const crc = (s) => { let c = 0xffff; for (const ch of s) { c ^= ch.charCodeAt(0) << 8; for (let i = 0; i < 8; i++) c = c & 0x8000 ? ((c << 1) ^ 0x1021) & 0xffff : (c << 1) & 0xffff; } return c.toString(16).toUpperCase().padStart(4, '0'); };
  check('tao QR chuyen khoan -> PENDING', r.status === 201 && tr.status === 'PENDING' && /^HNG\d+[A-Z]{4}$/.test(tr.transferContent) && tr.qrImage.startsWith('data:image/png'), tr?.transferContent);
  check('VietQR payload hop le (so tien, noi dung, CRC)', tr?.qrPayload?.startsWith('000201010212') && tr.qrPayload.includes('A000000727') && tr.qrPayload.includes('54047000') && tr.qrPayload.includes(tr.transferContent) && crc(tr.qrPayload.slice(0, -4)) === tr.qrPayload.slice(-4));
  r = await call('POST', '/payments/bank-transfer', { orderId: o2 }, tok); check('tao lai -> dung lai ma cu', r.j?.data?.paymentId === tr?.paymentId && r.j.data.transferContent === tr.transferContent);
  r = await call('POST', `/payments/${tr?.paymentId}/transferred`, null, tok); check('khach bao da chuyen -> VAN PENDING', r.status === 200 && r.j.data.status === 'PENDING' && !!r.j.data.customerNotifiedAt);
  r = await call('GET', `/orders/${o2}`, null, tok); check('chua co tien -> don chua PAID, chua co ve', r.j?.data?.status === 'PENDING' && r.j.data.tickets.length === 0);
  r = await call('POST', `/admin/payments/${tr?.paymentId}/confirm`, {}, tok); check('user tu xac nhan -> 403', r.status === 403);
  r = await call('POST', '/payments/webhooks/sepay', { transferType: 'in', content: tr?.transferContent, transferAmount: 7000 }); check('webhook khong co API key -> bi chan', r.status === 401 || r.status === 403, r.j?.errorCode);
  r = await call('GET', '/admin/payments?method=BANK_TRANSFER&status=PENDING&search=' + tr?.transferContent, null, adm); check('admin thay giao dich cho doi soat', r.j?.data?.items?.[0]?.paymentId === tr?.paymentId);
  r = await call('POST', `/admin/payments/${tr?.paymentId}/confirm`, { bankReference: 'FT-TEST-' + SUF }, adm); check('admin xac nhan da nhan tien -> SUCCESS', r.status === 200 && r.j.data.status === 'SUCCESS', r.j?.data?.confirmedBy);
  r = await call('GET', `/payments/${tr?.paymentId}`, null, tok); check('khach thay SUCCESS + ve phat hanh', r.j?.data?.status === 'SUCCESS' && r.j.data.ticketIds.length === 1);
  r = await call('POST', `/admin/payments/${tr?.paymentId}/confirm`, {}, adm); check('xac nhan lan 2 -> 409', r.status === 409, r.j?.errorCode);
  r = await call('POST', '/orders', { items: [{ ticketTypeId: 1, quantity: 1 }] }, tok); const o3 = r.j?.data?.orderId;
  r = await call('POST', '/payments/bank-transfer', { orderId: o3 }, tok); const tr3 = r.j?.data;
  r = await call('POST', `/admin/payments/${tr3?.paymentId}/reject`, { note: 'Khong thay tien' }, adm); check('admin tu choi -> FAILED', r.j?.data?.status === 'FAILED');
  r = await call('POST', '/payments/bank-transfer', { orderId: o3 }, tok); check('tao ma moi sau khi bi tu choi', r.status === 201 && r.j.data.paymentId !== tr3?.paymentId); const tr4 = r.j?.data;
  r = await call('POST', `/orders/${o3}/cancel`, null, tok); r = await call('GET', `/payments/${tr4?.paymentId}`, null, tok); check('huy don -> huy ma chuyen khoan', r.j?.data?.status === 'CANCELLED');
  if (!hadAccount) { r = await call('DELETE', '/admin/payment-settings', null, adm); check('tra lai cai dat (tat chuyen khoan)', r.status === 200 && !r.j.data.accountNo); }
  r = await call('GET', '/tickets/me', null, tok); check('tickets/me', r.status === 200, `so ve=${r.j?.data?.length}`);
  r = await call('GET', `/tickets/${ticketId}/qr`, null, tok); check('ticket QR', r.j?.data?.image?.startsWith('data:image/png'), r.j?.data?.payload);
  const payload = r.j?.data?.payload;
  r = await call('POST', '/trip-histories', { origin: 'Hỏa Lò', destination: 'Trấn Quốc', routeData: { route: '09A > BIKE-SHARE' } }, tok); check('save trip', r.status === 201);
  r = await call('GET', '/trip-histories', null, tok); check('trip histories', r.status === 200, r.j?.data?.length);
  r = await call('GET', '/admin/statistics', null, tok); check('user vao admin -> 403', r.status === 403);
  r = await call('POST', '/auth/login', { email: 'admin@example.com', password: '123456' }); const at = r.j?.data?.token; check('login admin', !!at);
  r = await call('GET', '/admin/statistics?days=14', null, at); check('admin statistics', r.status === 200, `revenue=${r.j?.data?.overview?.totalRevenue}`);
  r = await call('POST', '/admin/tickets/verify', { qrData: payload }, at); check('soat ve hop le -> USED', r.j?.data?.valid === true && r.j.data.ticket.status === 'USED', r.j?.data?.reason);
  r = await call('POST', '/admin/tickets/verify', { qrData: payload }, at); check('soat lai -> khong hop le', r.j?.data?.valid === false, r.j?.data?.reason);
  r = await call('POST', '/admin/tickets/verify', { qrData: payload.slice(0, -2) + 'ZZ' }, at); check('QR gia -> sai chu ky', r.j?.data?.valid === false, r.j?.data?.reason);
  r = await call('GET', '/admin/users?page=1&pageSize=10', null, at); check('admin users', r.j?.data?.total >= 4, r.j?.data?.total);
  r = await call('GET', '/admin/orders?status=PAID', null, at); check('admin orders', r.status === 200, r.j?.data?.total);
  r = await call('POST', '/admin/stations', { stationCode: 'BUS-TEST-' + SUF, stationName: 'Tram test', latitude: 21.03, longitude: 105.85, transportTypeId: 1 }, at);
  check('admin create station', r.status === 201, r.j?.data?.stationId); const sid = r.j?.data?.stationId;
  r = await call('POST', '/admin/routes', { routeCode: 'BUSTEST' + SUF, routeName: 'Tuyen test', transportTypeId: 1, stations: [{ stationId: 1 }, { stationId: sid }] }, at);
  check('admin create route + stations', r.status === 201 && r.j.data.stations.length === 2); const rid = r.j?.data?.routeId;
  r = await call('POST', '/admin/trips', { routeId: rid, vehicleId: 1, tripCode: 'BUSTEST' + SUF + '-T1', departureTime: '09:00', arrivalTime: '09:20' }, at);
  check('admin create trip + stoptimes', r.status === 201 && r.j.data.stopTimes.length === 2, r.j?.data?.stopTimes?.map((s) => s.arrivalTime).join(','));
  r = await call('DELETE', `/admin/trips/${r.j?.data?.tripId}`, null, at); check('admin delete trip', r.status === 200);
  r = await call('DELETE', `/admin/routes/${rid}`, null, at); check('admin soft delete route', r.status === 200);
  r = await call('DELETE', `/admin/stations/${sid}`, null, at); check('admin soft delete station', r.status === 200);
  r = await call('GET', '/admin/attractions/18', null, at); const tl0 = r.j?.data?.timeline ?? null;
  const tlCount0 = String(tl0 ?? '').split('\n').filter((l) => l.includes('|')).length;
  r = await call('PUT', '/admin/attractions/18', { timeline: '2017 | Phố sách khai trương\n2024 | Mốc thử nghiệm ' + SUF }, at);
  r = await call('GET', '/attractions/18', null, at); check('admin sua moc lich su -> trang chi tiet cap nhat', r.j?.data?.timeline?.length === 2 && r.j.data.timeline[0].year === '2017', JSON.stringify(r.j?.data?.timeline?.[1]));
  r = await call('PUT', '/admin/attractions/18', { facts: 'Nhãn | ' + 'x'.repeat(4000) }, at); check('thong tin nhanh qua 4000 ky tu -> 400', r.status === 400 && r.j.errorCode === 'VALIDATION_ERROR', r.j?.errorCode);
  r = await call('PUT', '/admin/attractions/18', { timeline: null }, at); r = await call('GET', '/attractions/18', null, at);
  check('xoa moc lich su -> mang rong, trang van hien', r.status === 200 && Array.isArray(r.j.data.timeline) && r.j.data.timeline.length === 0 && r.j.data.facts.length >= 4, r.j?.data?.name);
  r = await call('PUT', '/admin/attractions/18', { timeline: tl0 }, at); r = await call('GET', '/attractions/18', null, at); check('tra lai moc lich su cu', r.status === 200 && tlCount0 >= 2 && r.j.data.timeline.length === tlCount0, `${r.j?.data?.timeline?.length}/${tlCount0}`);
  r = await call('GET', '/admin/trips?routeId=1', null, at); const busyTrip = r.j?.data?.[0];
  r = await call('DELETE', `/admin/vehicles/${busyTrip?.vehicleId}`, null, at); check('xoa xe dang co chuyen -> 409', r.status === 409, r.j?.errorCode);
  r = await call('POST', '/admin/trips', { routeId: 1, vehicleId: busyTrip?.vehicleId, tripCode: 'BUSTEST' + SUF + '-X', departureTime: busyTrip?.departureTime, arrivalTime: busyTrip?.arrivalTime }, at);
  check('xe da co chuyen trung gio -> 409', r.status === 409 && r.j.errorCode === 'VEHICLE_SCHEDULE_CONFLICT', r.j?.message);
  r = await call('POST', '/admin/trips', { routeId: 1, vehicleId: busyTrip?.vehicleId, tripCode: 'BUSTEST' + SUF + '-Y', departureTime: '10:00', arrivalTime: '09:00' }, at);
  check('gio den truoc gio di -> 400', r.status === 400 && r.j.errorCode === 'INVALID_TRIP_TIME', r.j?.errorCode);
  r = await call('GET', '/admin/trips', null, at); check('lich trinh tra du chuyen (> 500)', r.j?.data?.length > 1000, r.j?.data?.length);
  // ---- Cac truong hop bien / bao mat ----
  r = await call('GET', '/attractions?sort=constructor'); check('sort la -> mac dinh, khong loi 500', r.status === 200, r.status);
  r = await call('GET', '/stations/99999999999'); check('id qua lon -> 400', r.status === 400, r.j?.errorCode);
  r = await call('PUT', '/users/me', { fullName: '' }, tok); check('ho ten rong -> 400 (khong loi 500)', r.status === 400, r.j?.errorCode);
  r = await call('POST', '/routing/search', { origin: { latitude: 10.77, longitude: 106.70 }, destination: { attractionId: 1 } }, vt); check('diem ngoai Ha Noi -> 400', r.status === 400 && r.j.errorCode === 'OUT_OF_SERVICE_AREA', r.j?.message);
  r = await call('POST', '/routing/search', { origin: { attractionId: 2 }, destination: { attractionId: 1 }, departureTime: '25:99' }, vt); check('gio khoi hanh sai -> 400', r.status === 400 && r.j.errorCode === 'INVALID_TIME', r.j?.errorCode);
  r = await call('POST', '/admin/tickets/verify', { qrData: 'PTA|TK-X|ÀÀÀÀ' }, at); check('QR chu ky ky tu la -> khong hop le (khong loi 500)', r.status === 200 && r.j.data.valid === false, r.status);
  r = await call('POST', '/auth/login', { email: 'cuong@example.com', password: '123456' }); const ct = r.j?.data?.token;
  r = await call('PUT', '/admin/users/3', { status: 'LOCKED' }, at);
  r = await call('GET', '/users/me', null, ct); check('khoa tai khoan -> token cu bi chan ngay', r.status === 401 && r.j.errorCode === 'ACCOUNT_INACTIVE', r.j?.errorCode);
  r = await call('PUT', '/admin/users/3', { status: 'ACTIVE' }, at);
  r = await call('GET', '/users/me', null, ct); check('mo khoa -> dung lai binh thuong', r.status === 200, r.status);
  r = await call('PUT', '/admin/users/4', { status: 'LOCKED' }, at); check('admin tu khoa minh -> 400', r.status === 400, r.j?.errorCode);
  // ---- Quan tri vien xoa nguoi dung ----
  r = await call('DELETE', '/admin/users/3', null, tok); check('user xoa nguoi dung -> 403', r.status === 403, r.j?.errorCode);
  r = await call('DELETE', '/admin/users/4', null, at); check('admin tu xoa minh -> 400', r.status === 400 && r.j.errorCode === 'SELF_MODIFICATION', r.j?.errorCode);
  r = await call('DELETE', '/admin/users/99999999', null, at); check('xoa nguoi dung khong ton tai -> 404', r.status === 404, r.j?.errorCode);
  {
    // 2 tai khoan thu do api-test.bat tao truoc (database/98_test_users.sql) va xoa sach sau (99_cleanup_test_data.sql)
    const find = async (email) => (await call('GET', '/admin/users?search=' + encodeURIComponent(email), null, at)).j?.data?.items?.find((u) => u.email === email);
    const u1 = await find('xoa-test-1@example.com'), u2 = await find('xoa-test-2@example.com');
    if (!u1 || !u2) console.log('SKIP  xoa nguoi dung that: chua co tai khoan thu (chay bang api-test.bat de tu tao)');
    else {
      // Chua co don hang -> xoa han
      const t1 = (await call('POST', '/auth/login', { email: u1.email, password: '123456' })).j?.data?.token;
      r = await call('DELETE', `/admin/users/${u1.userId}`, null, at);
      check('xoa tai khoan chua co don -> xoa han (REMOVED)', r.status === 200 && r.j.data.mode === 'REMOVED', r.j?.message);
      r = await call('GET', '/users/me', null, t1); check('token cua tai khoan da xoa -> 401', r.status === 401 && r.j.errorCode === 'ACCOUNT_INACTIVE', r.j?.errorCode);
      r = await call('DELETE', `/admin/users/${u1.userId}`, null, at); check('xoa lai -> 404', r.status === 404, r.j?.errorCode);
      // Da mua ve -> an danh hoa: giu don da thanh toan (doanh thu), huy don dang cho + ve con han
      const t2 = (await call('POST', '/auth/login', { email: u2.email, password: '123456' })).j?.data?.token;
      r = await call('POST', '/orders', { items: [{ ticketTypeId: 1, quantity: 1 }] }, t2); const paidOrder = r.j?.data?.orderId;
      r = await call('POST', '/payments/card', { orderId: paidOrder, cardKind: 'INTERNATIONAL', cardNumber: '4242424242424242', cardHolder: 'TAI KHOAN THU', expiry: '12/30', cvv: '123' }, t2);
      r = await call('GET', `/tickets/${r.j?.data?.ticketIds?.[0]}/qr`, null, t2); const qr2 = r.j?.data?.payload;
      r = await call('POST', '/orders', { items: [{ ticketTypeId: 1, quantity: 1 }] }, t2); const pendingOrder = r.j?.data?.orderId;
      r = await call('GET', '/admin/users?search=' + encodeURIComponent(u2.email), null, at); const row = r.j?.data?.items?.[0];
      check('danh sach: so don da TT / dang cho / ve con han', row?.paidOrders === 1 && row.pendingOrders === 1 && row.activeTickets === 1, JSON.stringify(row && [row.paidOrders, row.pendingOrders, row.activeTickets]));
      const users0 = (await call('GET', '/admin/statistics', null, at)).j?.data?.overview?.totalUsers;
      r = await call('DELETE', `/admin/users/${u2.userId}`, null, at); const d = r.j?.data;
      check('xoa tai khoan da mua ve -> an danh hoa, huy 1 don cho + 1 ve', r.status === 200 && d.mode === 'ANONYMIZED' && d.keptOrders === 2 && d.cancelledOrders === 1 && d.cancelledTickets === 1, JSON.stringify(d));
      r = await call('GET', '/users/me', null, t2); check('token cu bi chan ngay', r.status === 401 && r.j.errorCode === 'ACCOUNT_INACTIVE', r.j?.errorCode);
      r = await call('POST', '/auth/login', { email: u2.email, password: '123456' }); check('email cu khong dang nhap duoc', r.status === 401, r.j?.errorCode);
      r = await call('GET', '/admin/users?search=' + encodeURIComponent('Người dùng đã xóa'), null, at); check('danh sach mac dinh an tai khoan da xoa', r.j?.data?.total === 0, r.j?.data?.total);
      r = await call('GET', '/admin/users?status=DELETED&pageSize=100', null, at); const gone = r.j?.data?.items?.find((u) => u.userId === u2.userId);
      check('loc "Da xoa": ho ten, email, SDT da bi xoa', gone?.status === 'DELETED' && gone.fullName === 'Người dùng đã xóa' && gone.email.endsWith('@hanoigo.invalid') && !gone.phone, `${gone?.fullName} ${gone?.email}`);
      r = await call('GET', '/admin/statistics', null, at); check('thong ke: bot 1 nguoi dung', r.j?.data?.overview?.totalUsers === users0 - 1, `${users0} -> ${r.j?.data?.overview?.totalUsers}`);
      r = await call('GET', `/admin/orders/${paidOrder}`, null, at); check('don da thanh toan van giu (doi soat doanh thu)', r.j?.data?.status === 'PAID', r.j?.data?.status);
      r = await call('GET', `/admin/orders/${pendingOrder}`, null, at); check('don dang cho -> CANCELLED', r.j?.data?.status === 'CANCELLED', r.j?.data?.status);
      r = await call('POST', '/admin/tickets/verify', { qrData: qr2 }, at); check('ve cua tai khoan da xoa -> soat ve khong hop le', !!qr2 && r.j?.data?.valid === false, r.j?.data?.reason);
      r = await call('PUT', `/admin/users/${u2.userId}`, { status: 'ACTIVE' }, at); check('khong mo khoa lai tai khoan da xoa -> 404', r.status === 404, r.j?.errorCode);
    }
  }
  r = await call('POST', '/admin/routing/rebuild', null, at); check('rebuild graph', r.status === 200, JSON.stringify(r.j?.data));
  // Ho Tay: diem den o bo ho (duong Thanh Nien), khong phai giua long ho -> khong phai di bo vong ho ~8 km
  r = await call('POST', '/routing/search', { origin: { attractionId: 7 }, destination: { attractionId: 15 }, preference: 'FASTEST', departureTime: '16:00' }, vt);
  check('tim duong toi Ho Tay: di bo < 2 km', r.status === 200 && r.j.data.routes[0].walkingDistance < 2000 && r.j.data.routes[0].totalDuration < 45,
    `${r.j?.data?.routes?.[0]?.totalDuration} phut, di bo ${r.j?.data?.routes?.[0]?.walkingDistance} m`);
  // ---- AI: goi y theo so thich + tro ly lap lo trinh (Gemini) ----
  r = await call('GET', '/attractions/suggestions?limit=4');
  check('goi y AI (khach): 4 dia diem kem ly do', r.status === 200 && r.j.data.items.length === 4 && r.j.data.items.every((x) => x.reason), `mode=${r.j?.data?.mode}`);
  const aiOn = r.j?.data?.mode === 'ai';
  r = await call('GET', '/attractions/suggestions?limit=4&q=' + encodeURIComponent('lịch sử, di tích thời phong kiến'), null, tok);
  const histCats = ['Di tích', 'Di sản', 'Bảo tàng', 'Tôn giáo'];
  check('goi y theo so thich "lich su": top 3 la di tich / bao tang', r.status === 200 && r.j.data.items.slice(0, 3).every((x) => histCats.includes(x.category)), r.j?.data?.items?.map((x) => x.name).join(', '));
  check('goi y ca nhan hoa theo lich su xem', r.status === 200 && r.j.data.basedOn.length > 0, r.j?.data?.basedOn?.join(', '));
  r = await call('GET', '/attractions/suggestions?q=' + encodeURIComponent('x'.repeat(301)));
  check('so thich qua dai -> 400', r.status === 400, r.j?.errorCode);
  r = await call('GET', '/assistant/status'); check('tro ly AI can dang nhap -> 401', r.status === 401, r.j?.errorCode);
  r = await call('POST', '/assistant/chat', { message: '   ' }, tok); check('tro ly: cau hoi rong -> 400', r.status === 400, r.j?.errorCode);
  // ---- AI tu van chon ve (POST /tickets/advice) ----
  const VERDICTS = ['BUY_PASS', 'KEEP_SINGLE', 'HAS_PASS', 'SINGLE_ONLY'];
  r = await call('POST', '/tickets/advice', {}); check('tu van chon ve can dang nhap -> 401', r.status === 401, r.j?.errorCode);
  r = await call('POST', '/tickets/advice', { habit: 'x'.repeat(501) }, tok); check('tu van: mo ta qua 500 ky tu -> 400', r.status === 400 && r.j.errorCode === 'VALIDATION_ERROR', r.j?.errorCode);
  r = await call('POST', '/tickets/advice', {}, tok);
  check('tu van theo ve da mua 30 ngay qua', r.status === 200 && r.j.data.basis === 'history' && r.j.data.history.singleTickets > 0 && r.j.data.items.length > 0 && r.j.data.items.every((x) => VERDICTS.includes(x.verdict)) && !!r.j.data.summary,
    `${r.j?.data?.mode} ${r.j?.data?.items?.map((x) => `${x.mode} ${x.ridesPerMonth} luot ${x.verdict}`).join(', ')}`);
  r = await call('POST', '/tickets/advice', { habit: 'Đi metro 2 lượt mỗi ngày, 5 ngày/tuần' }, tok);
  { const m = r.j?.data?.items?.find((x) => x.mode === 'METRO');
    check('tu van "metro 2 luot/ngay, 5 ngay/tuan" -> ~43 luot/thang, nen mua ve thang', r.status === 200 && r.j.data.basis === 'habit' && m?.ridesPerMonth === 43 && ['BUY_PASS', 'HAS_PASS'].includes(m.verdict) && !!m.pass && (m.verdict === 'HAS_PASS' || m.saving > 0),
      m ? `${m.ridesPerMonth} luot, ve luot ${m.singleCost}d, ${m.pass?.name} ${m.pass?.price}d -> ${m.verdict} (tiet kiem ${m.saving}d) [${r.j.data.mode}]` : `${r.status} ${r.j?.message ?? ''}`); }
  r = await call('POST', '/tickets/advice', { habit: 'abc' }, tok); check('tu van: mo ta khong ro -> hoi lai, khong goi y bua', r.status === 200 && r.j.data.items.length === 0 && !!r.j.data.question, (r.j?.data?.question ?? '').slice(0, 60));
  // ---- AI hoi dap tren trang dia diem (POST /attractions/:id/ask) ----
  r = await call('POST', '/attractions/11/ask', { question: 'Giá vé bao nhiêu?' }); check('hoi dap dia diem can dang nhap -> 401', r.status === 401, r.j?.errorCode);
  r = await call('POST', '/attractions/11/ask', { question: ' ' }, tok); check('hoi dap: cau hoi rong -> 400', r.status === 400, r.j?.errorCode);
  r = await call('POST', '/attractions/9999/ask', { question: 'Giá vé bao nhiêu?' }, tok); check('hoi dap: dia diem khong ton tai -> 404', r.status === 404, r.j?.errorCode);
  r = await call('POST', '/attractions/11/ask', { question: 'Giá vé vào cửa bao nhiêu?' }, tok);
  check('hoi dap Van Mieu: tra loi gia ve tu du lieu', r.status === 200 && /\d/.test(r.j.data.answer) && /đ|đồng|miễn phí/i.test(r.j.data.answer) && Array.isArray(r.j.data.followUps), `[${r.j?.data?.mode}] ${(r.j?.data?.answer ?? r.j?.message ?? '').slice(0, 90).replace(/\s+/g, ' ')}`);
  if (aiOn) {
    const a1 = r.j?.data?.answer ?? '';
    r = await call('POST', '/attractions/11/ask', { question: 'Còn trẻ em thì sao?', history: [{ question: 'Giá vé vào cửa bao nhiêu?', answer: a1 }] }, tok);
    check('hoi dap: cau hoi noi tiep hieu theo ngu canh (tre em)', r.status === 200 && /trẻ em|dưới|tuổi|miễn phí|giảm/i.test(r.j.data.answer), (r.j?.data?.answer ?? '').slice(0, 90).replace(/\s+/g, ' '));
    r = await aiCall('POST', '/assistant/chat', { message: 'Mình đi xe buýt 2 lượt mỗi ngày, thứ 2 – thứ 6. Có nên mua vé tháng không?' }, tok);
    const bus = r.j?.data?.ticketAdvice?.items?.find((x) => x.mode === 'BUS');
    check('tro ly: hoi ve thang -> goi recommend_ticket, tra the tu van', r.status === 200 && r.j.data.toolCalls.some((t) => t.name === 'recommend_ticket') && bus?.ridesPerMonth === 43,
      bus ? `BUS ${bus.ridesPerMonth} luot ${bus.verdict}` : `${r.status} ${r.j?.message ?? JSON.stringify(r.j?.data?.toolCalls)}`);
  }
  if (aiOn) {
    r = await aiCall('POST', '/assistant/chat', { message: 'Từ Hồ Gươm đến Văn Miếu, đi bộ ít thôi' }, tok);
    const rs = r.j?.data?.routes?.[0];
    check('tro ly: hieu cau hoi -> goi bo tim duong', r.status === 200 && rs && rs.fromRef === 'attraction:1' && rs.toRef === 'attraction:11' && rs.preference === 'LEAST_WALKING' && rs.routes.length > 0,
      `${r.status} ${rs ? `${rs.from} -> ${rs.to} [${rs.preference}]` : r.j?.message} ${r.j?.data?.elapsedMs ?? ''}ms`);
    check('tro ly: tra loi bang tieng Viet', r.status === 200 && /phút|đi bộ|tuyến|xe/i.test(r.j.data.reply), (r.j?.data?.reply ?? '').slice(0, 80).replace(/\s+/g, ' '));
    check('tro ly: khong lo ma noi bo (attraction:..) trong cau tra loi', r.status === 200 && !/(attraction|station):\d/.test(r.j.data.reply));
    r = await aiCall('POST', '/assistant/chat', { message: 'Lên lịch trình: 8 giờ sáng mai mình ở Nhà hát Lớn, đi Nhà tù Hỏa Lò rồi Văn Miếu' }, tok);
    const legs = r.j?.data?.routes ?? [];
    const l1 = legs[0], l2 = legs[1];
    const toMin = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
    check('tro ly: lich trinh nhieu diem -> plan_itinerary, 2 chang dung thu tu, gio noi tiep',
      r.status === 200 && r.j.data.toolCalls.some((t) => t.name === 'plan_itinerary') && legs.length === 2 &&
      l1.fromRef === 'attraction:5' && l1.toRef === 'attraction:6' && l2.toRef === 'attraction:11' && l1.departureTime === '08:00' &&
      toMin(l2.departureTime) >= toMin(l1.departureTime) + l1.routes[0].totalDuration,
      legs.map((x) => `${x.from} -> ${x.to} ${x.departureTime}`).join(' | ') || r.j?.message);
    r = await aiCall('POST', '/assistant/chat', { message: 'Viết giúp mình một bài thơ về mùa thu' }, tok);
    check('tro ly: cau hoi ngoai pham vi -> tu choi, khong goi cong cu', r.status === 200 && r.j.data.routes.length === 0 && r.j.data.toolCalls.length === 0, (r.j?.data?.reply ?? '').slice(0, 80).replace(/\s+/g, ' '));
  }
  /* ---------------- Thanh toan thu nghiem (sandbox): the test + tai khoan ngan hang test ---------------- */
  {
    const newOrder = async () => (await call('POST', '/orders', { items: [{ ticketTypeId: 1, quantity: 1 }] }, tok)).j?.data?.orderId;
    const card = (orderId, n) => call('POST', '/payments/card', { orderId, cardKind: 'INTERNATIONAL', cardNumber: n, cardHolder: 'NGUYEN VAN A', expiry: '12/29', cvv: '123' }, tok);
    r = await call('GET', '/payments/methods');
    check('sandbox: co bang the test + tai khoan test', r.j?.data?.sandbox?.enabled && r.j.data.sandbox.testCards.length >= 10 && r.j.data.sandbox.testAccounts.length >= 5,
      `${r.j?.data?.sandbox?.testCards?.length} the, ${r.j?.data?.sandbox?.testAccounts?.length} tai khoan`);
    r = await card(await newOrder(), '4000000000000069');
    check('sandbox: the het han -> FAILED expired_card', r.j?.data?.status === 'FAILED' && r.j.data.declineCode === 'expired_card', r.j?.data?.declineCode);
    r = await card(await newOrder(), '4000000000003220');
    const otpPid = r.j?.data?.paymentId;
    check('sandbox: the can OTP -> PENDING + nextAction OTP', r.j?.data?.status === 'PENDING' && r.j.data.nextAction === 'OTP', `${r.j?.data?.status} ${r.j?.data?.nextAction}`);
    r = await call('POST', `/payments/${otpPid}/otp`, { otp: '000000' }, tok);
    check('sandbox: OTP sai -> con 2 lan', r.j?.data?.status === 'PENDING' && r.j.data.otpAttemptsLeft === 2, r.j?.message);
    r = await call('POST', `/payments/${otpPid}/otp`, { otp: '123456' }, tok);
    check('sandbox: OTP dung -> SUCCESS, sinh ve', r.j?.data?.status === 'SUCCESS' && r.j.data.ticketIds.length === 1, r.j?.message);
    r = await card(await newOrder(), '4000000000000077');
    check('sandbox: the cho ngan hang xu ly -> PENDING WAIT', r.j?.data?.status === 'PENDING' && r.j.data.nextAction === 'WAIT', r.j?.data?.nextAction);
    const o2 = await newOrder();
    r = await call('POST', '/payments/bank-transfer', { orderId: o2 }, tok);
    const bp = r.j?.data?.paymentId;
    r = await call('POST', `/payments/${bp}/sandbox/bank`, { account: '000100010002' }, tok);
    check('sandbox: chuyen thieu -> van PENDING, co ghi chu', r.j?.data?.payment?.status === 'PENDING' && /thiếu/.test(r.j.data.payment.note ?? ''), r.j?.data?.payment?.note);
    r = await call('POST', `/payments/${bp}/sandbox/bank`, { account: '000100010006' }, tok);
    check('sandbox: ngan hang bao trung 2 lan -> SUCCESS, 1 ve', r.j?.data?.payment?.status === 'SUCCESS' && r.j.data.payment.ticketIds.length === 1 && r.j.data.events[1]?.result?.duplicate === true, r.j?.data?.message?.slice(0, 60));
  }

  /* ---------------- Kiem tra & toi uu lich trinh ---------------- */
  {
    // Thu Hai: Lang Bac nghi -> phuong an de xuat bo Lang; thu Tu: Lang buoi chieu da dong -> dua len dau
    const plan = (date) => call('POST', '/itinerary/check', { date, startTime: '08:00', start: 'attraction:1', explain: false,
      stops: [{ place: 'attraction:15' }, { place: 'attraction:11' }, { place: 'attraction:7' }, { place: 'attraction:8' }] }, vt);
    r = await plan('2026-12-07');
    check('lich trinh: Lang Bac nghi thu Hai -> CLOSED_DAY + de xuat bo', r.status === 200 && r.j.data.original.issues.some((i) => i.code === 'CLOSED_DAY') && r.j.data.dropped.length === 1,
      `${r.j?.data?.original?.score} -> ${r.j?.data?.optimized?.score}`);
    r = await plan('2026-12-02');
    const opt = r.j?.data?.optimized;
    check('lich trinh: Lang Bac buoi chieu -> AFTER_CLOSE, toi uu dua Lang len dau, diem tang',
      r.status === 200 && r.j.data.original.issues.some((i) => i.code === 'AFTER_CLOSE') && opt && r.j.data.stops[opt.order[0]].attractionId === 8 && opt.score > r.j.data.original.score,
      `${r.j?.data?.original?.score} -> ${opt?.score} (${r.j?.data?.optimizer?.method})`);
    check('lich trinh: diem tang = diem de xuat - diem lich trinh hien tai',
      r.status === 200 && opt && r.j.data.improvement?.scoreGain === opt.score - r.j.data.original.score,
      `+${r.j?.data?.improvement?.scoreGain} (${r.j?.data?.original?.score} -> ${opt?.score})`);
    r = await call('POST', '/itinerary/check', { stops: [{ place: 'attraction:15' }] });
    check('lich trinh: can dang nhap -> 401', r.status === 401, r.j?.errorCode);
    r = await call('POST', '/itinerary/check', { stops: [] }, vt);
    check('lich trinh: khong co diem -> 400', r.status === 400);
    // App Android gui diem toa do kem ten: "geo:lat,lng|Ten" -> giu ten (khong thanh "diem thu 2")
    r = await call('POST', '/itinerary/check', { date: '2026-12-02', startTime: '08:00', explain: false, optimize: false,
      start: 'geo:21.028700,105.852200|Khách sạn Hồ Gươm', stops: [{ place: 'attraction:15' }, { place: 'geo:21.036800,105.834600|Nhà bạn Lan' }] }, vt);
    check('lich trinh: diem toa do kem ten (app Android) -> giu ten diem',
      r.status === 200 && r.j.data.start?.name === 'Khách sạn Hồ Gươm' && r.j.data.stops[1]?.name === 'Nhà bạn Lan' && r.j.data.stops[1].ref === 'geo:21.036800,105.834600',
      `${r.j?.data?.start?.name} / ${r.j?.data?.stops?.[1]?.name}`);
  }

  /* ---------------- RAG: kho tri thuc ---------------- */
  r = await call('GET', '/admin/knowledge/search?q=' + encodeURIComponent('chuyển khoản hết hạn') + '&k=3', null, at);
  check('RAG: truy xuat dung doan huong dan chuyen khoan het han', r.status === 200 && /hết hạn/i.test(r.j.data.results[0]?.title ?? ''), r.j?.data?.results?.[0]?.title);
  r = await call('GET', '/admin/knowledge', null, at);
  check('RAG: kho tri thuc co du 4 nguon', r.status === 200 && ['ATTRACTION', 'ROUTE', 'TICKET', 'GUIDE'].every((k) => r.j.data.bySource[k]?.chunks > 0), `${r.j?.data?.chunks} doan, ${r.j?.data?.withVector} co vector`);

  console.log(`\n${pass} PASS, ${fail} FAIL`);
})().catch((e) => console.log('CRASH', e));
