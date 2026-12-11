import { slice2Fixture } from './slice2-fixture';
import { decodeJwt } from 'jose';
export async function slice3Fixture() {
  const f = await slice2Fixture();
  const outsider = await f.student('outsider@unsch.edu.pe'),
    adminBase = await f.student('admin3@unsch.edu.pe');
  const claims = decodeJwt(adminBase.cookie.split('=')[1]!);
  const sid = String(claims.sid);
  await f.bindings.DB.batch([
    f.bindings.DB.prepare("UPDATE users_accounts SET role='ADMIN' WHERE id=?").bind(adminBase.id),
    f.bindings.DB.prepare('UPDATE users_sessions SET mfa_verified_at=? WHERE id=?').bind(
      f.now(),
      sid,
    ),
  ]);
  const jwt = await f.security.sign({
    sub: adminBase.id,
    sid,
    iat: f.now(),
    exp: f.now() + 86400,
    authVersion: 1,
    amr: ['pwd', 'otp'],
  });
  const admin = { ...adminBase, cookie: 'um_session=' + jwt };
  return { ...f, outsider, admin };
}
