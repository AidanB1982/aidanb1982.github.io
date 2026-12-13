// Navigation eligibility only. Never use this Boolean to unlock native files.
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const columns = "subject,role,scope,starts_at,expires_at,revoked_at";
export async function lookupCreativeRole({client,subject,isOnline,now=Date.now}) {
  try {
    if (typeof subject !== "string" || !uuid.test(subject) || !isOnline()) return false;
    // A cached local Reader identity is not proof of a current online account.
    const {data: identity,error: identityError} = await client.auth.getUser();
    const user = identity?.user;
    if (identityError || user?.id !== subject || user.is_anonymous !== false || !user.email_confirmed_at || !isOnline()) return false;
    const {data,error} = await client.from("sgeul_studio_role_grants")
      .select(columns).eq("subject",subject).eq("role","AUTHOR")
      .eq("scope","creative-early-access").limit(2);
    if (error || !isOnline() || !Array.isArray(data) || data.length !== 1) return false;
    const grant = data[0], time = now();
    if (!grant || typeof grant.starts_at !== "string" || typeof grant.expires_at !== "string") return false;
    const start = Date.parse(grant.starts_at), expiry = Date.parse(grant.expires_at);
    return grant.subject === subject && grant.role === "AUTHOR" &&
      grant.scope === "creative-early-access" && grant.revoked_at === null &&
      Number.isFinite(time) && Number.isFinite(start) && Number.isFinite(expiry) &&
      start <= time && time < expiry;
  } catch { return false; }
}
