import React, { useEffect, useMemo, useState } from 'react';
import { ApprovalDelegation } from '../components/ApprovalDelegation';
import * as idn from '../lib/identity';
import { useStore, can, type Capability as _C } from '../lib/store';
import { AccessGrantsAdmin } from '../components/AccessGrants';
import { AdminAccessTokensTab } from '../components/AccessTokensPanel';
import { PageHead, Tabs, RoleBadge, Avatar, Toggle, Field, Modal, Confirm, Chip } from '../components/ui';
import { ROLES, type Role, ALL_FLAGS, type FlagKey } from '../lib/types';
import { cx, fmtDateTime, pad, relTime } from '../lib/utils';
import { DocBrandingSection } from '../components/DocBrandingSection';
import { WorkspaceTab, ServerModulesTab, PlanTab, OfflinePolicyTab } from './WorkspaceSettings';
import { CloudConnections } from '../components/CloudStorage';
import { OfficesTab } from './OfficesAdmin';
import { DeliveryPolicy } from '../components/NotificationSettings';
import { BACKEND_MODE } from '../lib/supabase';
import { IcShield, IcPlus, IcSearch, IcCheck, IcX, IcAlert, IcStamp, IcUsers, IcSpark, IcLogout, IcLock } from '../components/icons';
import { ImageCropperModal, type CropPreset } from '../components/ImageCropperModal';
import {
  BRAND_ACCENTS,
  DEFAULT_PLACEMENTS,
  HERO_COLOR_PRESETS,
  LOGO_MIME_TYPES,
  ORG_BRANDING_EVENT,
  brandInitials,
  buildHeroGradient,
  clearOrgBranding,
  hasCustomOrgBranding,
  isLightColor,
  loadOrgBranding,
  saveOrgBranding,
  type OrgBranding,
} from '../lib/org-branding';

type AdminTab = 'users' | 'offices' | 'access' | 'tokens' | 'grants' | 'roles' | 'aiseats' | 'modules' | 'workspace' | 'cloud' | 'plan' | 'org' | 'workflow' | 'notifications' | 'audit' | 'security' | 'danger' | 'offline' | 'docbrand';

const MATRIX: { cap: _C; label: string }[] = [
  { cap: 'register', label: 'Register correspondence' },
  { cap: 'create', label: 'Create records (documents, tasks, meetings, matters)' },
  { cap: 'assign', label: 'Assign & delegate' },
  { cap: 'respond', label: 'Dispatch responses' },
  { cap: 'approve', label: 'Approve documents & memos' },
  { cap: 'finance', label: 'Record financial transactions & manage budgets' },
  { cap: 'announce', label: 'Publish organisation announcements' },
  { cap: 'archive', label: 'Archive / restore records' },
  { cap: 'manageDept', label: 'Manage departments' },
  { cap: 'manageUsers', label: 'Manage users & AI seats' },
  { cap: 'manageOrg', label: 'Organisation settings, branding & modules' },
  { cap: 'viewAudit', label: 'View audit trail' },
];

export function Admin() {
  const { canUser, org } = useStore();
  const available: { id: AdminTab; label: string }[] = [];
  if (canUser('manageUsers')) available.push({ id: 'users', label: 'Users' }, { id: 'tokens', label: 'Access tokens' }, { id: 'access', label: 'Delegation' });
  if (canUser('manageUsers') && BACKEND_MODE) available.push({ id: 'grants', label: 'Temporary access' });
  available.push({ id: 'roles', label: 'Roles & Permissions' });
  if (canUser('manageUsers')) available.push({ id: 'aiseats', label: 'AI Assistant' });
  if (canUser('manageOrg') && BACKEND_MODE) available.push({ id: 'workspace', label: 'Workspace' });
  if (canUser('manageOrg')) available.push({ id: 'offices', label: 'Offices' });
  if (canUser('manageOrg')) available.push({ id: 'docbrand', label: 'Documents' });
  if (canUser('manageOrg')) available.push({ id: 'modules', label: 'Modules' });
  if (canUser('manageOrg') && BACKEND_MODE) available.push({ id: 'cloud', label: 'Cloud storage' });
  if (canUser('manageOrg') && BACKEND_MODE) available.push({ id: 'offline', label: 'Offline' });
  if (canUser('manageOrg') && BACKEND_MODE) available.push({ id: 'plan', label: 'Plan' });
  if (canUser('manageOrg')) available.push({ id: 'org', label: 'Organisation' }, { id: 'workflow', label: 'Workflows' }, { id: 'notifications', label: 'Notifications' });
  if (canUser('viewAudit')) available.push({ id: 'audit', label: 'Audit Logs' });
  if (canUser('viewAudit')) available.push({ id: 'security', label: 'Security' });
  if (canUser('manageOrg')) available.push({ id: 'danger', label: 'Data' });
  const [tab, setTab] = useState<AdminTab>(available[0]?.id ?? 'roles');

  return (
    <div>
      <PageHead kicker="Administration" title="Admin console"
        sub="Users, granular permissions, organisation settings, approval workflows and the immutable audit trail." />
      <Tabs active={tab} onChange={(t) => setTab(t as AdminTab)} tabs={available} />
      <div className="mt-4">
        {tab === 'users' && <UsersTab />}
        {tab === 'tokens' && <AdminAccessTokensTab />}
        {tab === 'access' && <DelegationTab />}
        {tab === 'grants' && <AccessGrantsAdmin />}
        {tab === 'offices' && <OfficesTab />}
        {tab === 'roles' && <RolesTab />}
        {tab === 'aiseats' && <AISeatsTab />}
        {tab === 'modules' && (BACKEND_MODE ? <ServerModulesTab /> : <ModulesTab />)}
        {tab === 'workspace' && <WorkspaceTab />}
        {tab === 'docbrand' && org && <div className="max-w-3xl"><DocBrandingSection orgId={org.id} /></div>}
        {tab === 'cloud' && <CloudConnections scope="organisation" />}
        {tab === 'offline' && <OfflinePolicyTab />}
        {tab === 'plan' && <PlanTab />}
        {tab === 'org' && <OrgTab />}
        {tab === 'workflow' && <WorkflowTab />}
        {tab === 'notifications' && <NotifTab />}
        {tab === 'audit' && <AuditTab />}
        {tab === 'security' && <SecurityTab />}
        {tab === 'danger' && <DangerTab />}
      </div>
    </div>
  );
}


/* Pending invitations (backend mode). Read through RLS; revoked through the server. */
function PendingInvitations({ orgId, canManage, refreshKey }: { orgId: string; canManage: boolean; refreshKey: number }) {
  const { toast, resendInvite } = useStore();
  const [rows, setRows] = useState<idn.InvitationRow[] | null>(null);
  const [err, setErr] = useState('');
  const [tick, setTick] = useState(0);
  const [shown, setShown] = useState<{ id: string; link: string } | null>(null);
  useEffect(() => {
    let alive = true;
    idn.listInvitations(orgId).then((r) => { if (!alive) return; if (r.ok) { setRows(r.data ?? []); setErr(''); } else setErr(r.error ?? 'Could not load invitations.'); });
    return () => { alive = false; };
  }, [orgId, refreshKey, tick]);
  if (err) return <p className="text-[12px] text-clay-600 mb-4" role="alert">{err}</p>;
  if (!rows || rows.length === 0) return null;
  return (
    <div className="card mb-4 overflow-hidden">
      <p className="px-4 py-2.5 text-[12px] font-semibold text-ink border-b border-line-soft">Pending invitations ({rows.length})</p>
      <ul className="divide-y divide-line-soft">
        {rows.map((r) => (
          <li key={r.id} className="px-4 py-2.5 flex flex-wrap items-center gap-3 text-[12.5px]">
            <span className="flex-1 min-w-0 truncate"><span className="font-medium text-ink">{r.email}</span><span className="text-ink-faint"> · {r.roles?.name ?? 'Staff'} · expires {new Date(r.expires_at).toLocaleDateString()} · {r.emailed_at ? 'email sent' : r.email_error ? 'email not sent' : 'no email yet'}</span></span>
            {canManage && <button className="btn-ghost btn-sm" onClick={async () => {
              const x = await resendInvite(r.id);
              if (!x.ok) { toast(x.error ?? 'Could not resend.', 'error'); return; }
              toast(x.emailed ? 'Invitation emailed again. The previous link no longer works.' : 'A new link was issued, but no email was sent because email delivery is not configured yet.', x.emailed ? 'success' : 'info'); setTick((t) => t + 1);
            }}>Resend</button>}
            {canManage && <button className="btn-ghost btn-sm" onClick={async () => {
              const x = await idn.issueInvitationLink(r.id);
              if (!x.ok || !x.data) { toast(x.error ?? 'Could not create a link.', 'error'); return; }
              try { await navigator.clipboard.writeText(x.data.link); toast('Link copied. Send it only to this person. Any earlier link no longer works.'); setShown(null); }
              catch { setShown({ id: r.id, link: x.data.link }); toast('Copy the link shown below the name.', 'info'); }
              setTick((t) => t + 1);
            }}>Copy link</button>}
            {canManage && <button className="btn-ghost btn-sm !text-clay-600" onClick={async () => {
              const x = await idn.revokeInvitation(r.id);
              if (!x.ok) { toast(x.error ?? 'Could not revoke.', 'error'); return; }
              toast('Invitation revoked'); setTick((t) => t + 1);
            }}>Revoke</button>}
            {shown?.id === r.id && <input readOnly aria-label="Invitation link" className="input basis-full font-mono text-[11px]" value={shown.link} onFocus={(e) => e.currentTarget.select()} />}
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ── users ───────────────────────────────────────────────────────────── */
function UsersTab() {
  const { users, departments, me, canUser, addUser, updateUser, toast, backend, lastInviteEmailed } = useStore();
  const [addOpen, setAddOpen] = useState(false);
  const [f, setF] = useState({ name: '', email: '', title: '', role: 'Staff' as Role, departmentId: '' });
  const seats = users.filter((u) => u.active).length;
  const [off, setOff] = useState<string | null>(null);

  const submit = async () => {
    if (!f.name.trim() || !/\S+@\S+\.\S+/.test(f.email)) { toast('Name and a valid email are required.', 'error'); return; }
    const r = await addUser({ name: f.name.trim(), email: f.email.trim(), title: f.title.trim() || 'Staff', role: f.role, departmentId: f.departmentId || undefined, active: true });
    if (!r.ok) { toast(r.error ?? 'Unable to add user.', 'error'); return; }
    toast(backend ? (lastInviteEmailed() ? `Invitation emailed to ${f.email.trim()}. They join after opening the link and verifying their email.` : `Invitation recorded for ${f.email.trim()}, but no email was sent because email delivery is not configured yet. Ask them to create an account with that address.`) : `${f.name} invited — email verification pending, temporary credential "cortexa"`);
    setAddOpen(false); setF({ name: '', email: '', title: '', role: 'Staff', departmentId: '' });
  };

  return (
    <div>
      <div className="card p-4 mb-4 flex flex-wrap items-center gap-4">
        <div className="flex-1 min-w-[220px]">
          <div className="flex items-center justify-between text-[12px] mb-1.5">
            <span className="font-semibold text-ink flex items-center gap-1.5"><IcUsers size={14} className="text-pine-600" /> Seat utilisation</span>
            <span className="ref text-ink-faint">{seats} / 20 seats</span>
          </div>
          <div className="h-2 rounded-full bg-line-soft overflow-hidden">
            <div className={cx('h-full rounded-full transition-all duration-700', seats >= 20 ? 'bg-clay-500' : 'bg-pine-600')} style={{ width: `${(seats / 20) * 100}%` }} />
          </div>
          <p className="text-[11px] text-ink-faint mt-1.5">The seat limit is plan-configurable on the platform — enforced server-side, never in the UI alone.</p>
        </div>
        {canUser('manageUsers') && <button className="btn-primary" onClick={() => setAddOpen(true)}><IcPlus size={14} /> Add user</button>}
      </div>

      {backend && me && <PendingInvitations orgId={me.orgId} canManage={canUser('manageUsers')} refreshKey={users.length} />}

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px]">
            <thead><tr><th className="th">User</th><th className="th">Role</th><th className="th">Department</th><th className="th">Change role</th><th className="th">Active</th><th className="th">Offboard</th></tr></thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className={cx(!u.active && 'opacity-55')}>
                  <td className="td">
                    <span className="flex items-center gap-2.5">
                      <Avatar name={u.name} color={u.color} size={28} />
                      <span className="min-w-0">
                        <span className="block text-[13px] font-medium text-ink truncate">{u.name}{u.id === me?.id && <span className="text-ink-faint font-normal"> · you</span>}</span>
                        <span className="block text-[11px] text-ink-faint truncate">{u.email} · {u.title}</span>
                      </span>
                    </span>
                  </td>
                  <td className="td"><RoleBadge role={u.role} /></td>
                  <td className="td">
                    <select className="input !h-7.5 !text-[12px] !w-auto" value={u.departmentId ?? ''} disabled={!canUser('manageUsers') || backend} title={backend ? 'Department changes arrive with the Administration Centre' : undefined}
                      onChange={(e) => updateUser(u.id, { departmentId: e.target.value || undefined })}>
                      <option value="">—</option>
                      {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                    </select>
                  </td>
                  <td className="td">
                    <select className="input !h-7.5 !text-[12px] !w-auto" value={u.role} disabled={!canUser('manageUsers') || u.id === me?.id}
                      onChange={(e) => updateUser(u.id, { role: e.target.value as Role })}>
                      {ROLES.filter((r) => r !== 'Super Admin').map((r) => <option key={r}>{r}</option>)}
                    </select>
                  </td>
                  <td className="td">
                    <Toggle checked={u.active} disabled={u.id === me?.id || !canUser('manageUsers')}
                      onChange={(v) => updateUser(u.id, { active: v })} />
                  </td>
                  <td className="td">
                    {u.id !== me?.id && canUser('manageUsers') && u.active && <button className="btn-ghost btn-sm !text-clay-600" onClick={() => setOff(u.id)}>Offboard…</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {off && <OffboardModal userId={off} onClose={() => setOff(null)} />}
      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Add user" subtitle={backend ? 'An invitation is recorded. The person creates an account with this email and verifies it.' : 'An invitation is recorded; the user signs in with the demo password'}
        footer={<><button className="btn-ghost" onClick={() => setAddOpen(false)}>Cancel</button><button className="btn-primary" onClick={submit}>Invite user</button></>}>
        <div className="grid sm:grid-cols-2 gap-3">
          <Field label="Full name" req><input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
          <Field label="Email" req><input className="input" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} placeholder="name@cortexa.demo" /></Field>
          <Field label="Job title"><input className="input" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
          <Field label="Role">
            <select className="input" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value as Role })}>
              {ROLES.filter((r) => r !== 'Super Admin').map((r) => <option key={r}>{r}</option>)}
            </select>
          </Field>
          <div className="sm:col-span-2">
            <Field label="Department">
              <select className="input" value={f.departmentId} onChange={(e) => setF({ ...f, departmentId: e.target.value })}>
                <option value="">—</option>{departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </Field>
          </div>
        </div>
      </Modal>
    </div>
  );
}

/* ── roles matrix ────────────────────────────────────────────────────── */
function RolesTab() {
  const displayRoles = ROLES.filter((r) => r !== 'Super Admin');
  return (
    <div className="card overflow-hidden">
      <div className="px-4 py-3 border-b border-line-soft flex items-center gap-2">
        <IcShield size={15} className="text-pine-600" />
        <p className="text-[12.5px] text-ink-soft">Granular capability matrix. Enforcement happens server-side on every request — the interface only reflects it.</p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[820px]">
          <thead><tr><th className="th">Capability</th>{displayRoles.map((r) => <th key={r} className="th text-center">{r.replace('Organisation ', 'Org ')}</th>)}</tr></thead>
          <tbody>
            {MATRIX.map((row) => (
              <tr key={row.cap}>
                <td className="td text-[12.5px] text-ink font-medium">{row.label}</td>
                {displayRoles.map((r) => (
                  <td key={r} className="td text-center">
                    {can(r, row.cap)
                      ? <span className="inline-flex w-5 h-5 rounded-full bg-moss-100 text-moss-700 items-center justify-center"><IcCheck size={11} /></span>
                      : <span className="inline-flex w-5 h-5 rounded-full bg-line-soft text-ink-faint items-center justify-center"><IcX size={10} /></span>}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="px-4 py-3 text-[11.5px] text-ink-faint border-t border-line-soft">Confidentiality levels add a second axis: Staff & Viewers see up to Internal; Secretaries, Records Officers and Department Heads up to Confidential; Executives and Admins see Highly Confidential records.</p>
    </div>
  );
}

/* ── organisation ────────────────────────────────────────────────────── */
function OrgTab() {
  const { org, me, db, canUser, updateOrg, toast } = useStore();
  const [f, setF] = useState({ name: org?.name ?? '', type: org?.type ?? 'NGO', address: org?.address ?? '', email: org?.email ?? '', phone: org?.phone ?? '', logoInitials: org?.logoInitials ?? '', refPrefix: org?.refPrefix ?? 'ORG' });
  const [brand, setBrand] = useState<OrgBranding>(() => {
    const cur = loadOrgBranding();
    return {
      ...cur,
      name: cur.name || org?.name || '',
      desc: cur.desc || 'Sign in with your institutional account',
    };
  });
  const [logoErr, setLogoErr] = useState('');
  const [cropState, setCropState] = useState<{ src: string; target: 'logo' | 'banner'; preset: CropPreset } | null>(null);
  const [savedAt, setSavedAt] = useState<string | undefined>(() => loadOrgBranding().updatedAt);

  useEffect(() => {
    const sync = () => {
      const cur = loadOrgBranding();
      setSavedAt(cur.updatedAt);
    };
    window.addEventListener(ORG_BRANDING_EVENT, sync);
    return () => window.removeEventListener(ORG_BRANDING_EVENT, sync);
  }, []);

  if (!org) return null;
  const year = new Date().getFullYear();
  const key = `${me?.orgId}:IN:ADM:${year}`;
  const nextSeq = (db.counters[key] || 0) + 1;
  const canEdit = canUser('manageOrg');

  const openCropForFile = (file: File | undefined, target: 'logo' | 'banner') => {
    setLogoErr('');
    if (!file) return;
    if (!LOGO_MIME_TYPES.includes(file.type)) {
      setLogoErr('Choose a PNG, JPG, SVG, or WebP image.');
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      setLogoErr('Image file must be 6 MB or smaller.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (result) {
        setCropState({
          src: result,
          target,
          preset: target === 'banner' ? 'banner' : 'square',
        });
      }
    };
    reader.onerror = () => setLogoErr('Could not read that image file.');
    reader.readAsDataURL(file);
  };

  const applyBranding = () => {
    const nextName = brand.name.trim() || org.name;
    const clean: OrgBranding = {
      name: nextName,
      desc: brand.desc.trim(),
      accent: brand.accent,
      logo: brand.logo,
      heroBg: brand.heroBg,
      heroAccent: brand.heroAccent,
      heroBanner: brand.heroBanner,
      placements: { ...DEFAULT_PLACEMENTS, ...brand.placements },
    };
    saveOrgBranding(clean);
    updateOrg({
      name: nextName,
      logoInitials: brandInitials(nextName),
      logoUrl: clean.logo || undefined,
      brand: { ...(org.brand ?? { primary: clean.accent, secondary: clean.accent }), primary: clean.accent },
    });
    setSavedAt(new Date().toISOString());
    toast('Organisation branding, hero colour, and logo placements saved.', 'success');
  };

  const resetBranding = () => {
    clearOrgBranding();
    setBrand({
      name: org.name,
      desc: 'Sign in with your institutional account',
      accent: '#0b8cd0',
      logo: '',
      heroBg: '',
      heroAccent: '',
      heroBanner: '',
      placements: { ...DEFAULT_PLACEMENTS },
    });
    updateOrg({ logoUrl: undefined });
    setSavedAt(undefined);
    setLogoErr('');
    toast('Branding reset to CORTEXA default.');
  };

  const previewName = brand.name.trim() || org.name;
  const isCustomActive = hasCustomOrgBranding(loadOrgBranding());
  const previewHeroBg = brand.heroBg || '#170f42';
  const previewHeroLight = isLightColor(previewHeroBg);
  const previewHeroAccent = brand.heroAccent || (previewHeroLight ? brand.accent : '#05e1f7');

  return (
    <div className="space-y-4">
      {/* Organisation Branding Studio (inside app — updates Home, Clarity First Hero, Sign-in, Header, Lock Screen & Reports) */}
      <div className="card p-5">
        <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-line-soft">
          <div>
            <p className="cx-kicker">Identity &amp; appearance</p>
            <h3 className="font-display font-bold text-[17px] text-ink mt-1">Organisation branding &amp; home hero</h3>
            <p className="text-[12.5px] text-ink-soft mt-0.5 max-w-2xl">
              Upload and crop your logo, choose where it strategically appears, and customise the colour and backdrop of the &ldquo;Clarity first&rdquo; home panel. Changes take effect across the entire organisation immediately after saving.
            </p>
          </div>
          <span className={cx('text-[11.5px] font-mono shrink-0', isCustomActive ? 'text-pine-600' : 'text-ink-faint')}>
            {isCustomActive ? (savedAt ? `Active · updated ${relTime(savedAt)}` : 'Active') : 'Default CORTEXA'}
          </span>
        </div>

        <div className="grid lg:grid-cols-[1.15fr_0.85fr] gap-6 pt-4">
          <div className="space-y-5">
            {/* Logo Uploader (with interactive cropping) */}
            <div className="flex flex-wrap items-center gap-4">
              <div
                className="w-[76px] h-[76px] rounded-2xl border border-line bg-surface-elevated grid place-items-center overflow-hidden shrink-0 font-display font-extrabold text-[22px]"
                style={{ color: brand.accent }}
              >
                {brand.logo ? (
                  <img src={brand.logo} alt={previewName} className="w-full h-full object-contain p-1.5" />
                ) : (
                  brandInitials(previewName)
                )}
              </div>
              <div className="space-y-1.5 flex-1 min-w-[200px]">
                <p className="text-[12.5px] font-semibold text-ink">Organisation logo</p>
                <p className="text-[11.5px] text-ink-faint">Upload PNG, JPG, SVG, or WebP. You can crop, zoom, rotate, and set transparent/white/dark background.</p>
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <label className={cx('btn-ghost btn-sm cursor-pointer', !canEdit && 'opacity-50 pointer-events-none')}>
                    <span>{brand.logo ? 'Replace & crop logo' : 'Upload & crop logo'}</span>
                    <input
                      type="file"
                      accept={LOGO_MIME_TYPES.join(',')}
                      className="sr-only"
                      disabled={!canEdit}
                      onChange={(e) => { openCropForFile(e.target.files?.[0], 'logo'); e.currentTarget.value = ''; }}
                    />
                  </label>
                  {brand.logo && (
                    <button
                      type="button"
                      className="btn-ghost btn-sm"
                      disabled={!canEdit}
                      onClick={() => setCropState({ src: brand.logo, target: 'logo', preset: 'square' })}
                    >
                      Re-crop
                    </button>
                  )}
                  {brand.logo && (
                    <button
                      type="button"
                      className="btn-ghost btn-sm !text-clay-600"
                      disabled={!canEdit}
                      onClick={() => { setBrand((b) => ({ ...b, logo: '' })); setLogoErr(''); }}
                    >
                      Remove
                    </button>
                  )}
                </div>
                {logoErr && <p className="text-[11.5px] text-clay-600" role="alert">{logoErr}</p>}
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <Field label="Display name" req>
                <input
                  className="input"
                  maxLength={64}
                  disabled={!canEdit}
                  value={brand.name}
                  onChange={(e) => setBrand((b) => ({ ...b, name: e.target.value }))}
                  placeholder={org.name}
                />
              </Field>
              <Field label="Workspace descriptor">
                <input
                  className="input"
                  maxLength={80}
                  disabled={!canEdit}
                  value={brand.desc}
                  onChange={(e) => setBrand((b) => ({ ...b, desc: e.target.value }))}
                  placeholder="Sign in with your institutional account"
                />
              </Field>
            </div>

            {/* Brand Accent */}
            <div>
              <p className="text-[11.5px] font-semibold text-ink-soft mb-2">Brand accent colour</p>
              <div className="flex flex-wrap items-center gap-2">
                {BRAND_ACCENTS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    disabled={!canEdit}
                    aria-label={`Choose accent colour ${hex}`}
                    onClick={() => setBrand((b) => ({ ...b, accent: hex }))}
                    className={cx(
                      'w-8 h-8 rounded-[9px] border-2 cursor-pointer transition-transform hover:scale-105',
                      brand.accent.toLowerCase() === hex.toLowerCase() ? 'border-ink scale-105' : 'border-transparent',
                    )}
                    style={{ background: hex }}
                  />
                ))}
                <label className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-[9px] border border-line bg-surface-elevated text-[11px] font-mono text-ink-soft cursor-pointer">
                  <input
                    type="color"
                    disabled={!canEdit}
                    value={brand.accent}
                    onChange={(e) => setBrand((b) => ({ ...b, accent: e.target.value }))}
                    className="w-4 h-4 border-0 bg-transparent p-0 cursor-pointer"
                  />
                  <span>{brand.accent.toUpperCase()}</span>
                </label>
              </div>
            </div>

            {/* Clarity First Hero Panel Colour & Optional Banner */}
            <div className="pt-3 border-t border-line-soft space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-[12.5px] font-semibold text-ink">&ldquo;Clarity first&rdquo; home panel colour</p>
                  <p className="text-[11.5px] text-ink-faint">Text contrast adjusts automatically for dark or light themes.</p>
                </div>
                {(brand.heroBg || brand.heroAccent || brand.heroBanner) && (
                  <button
                    type="button"
                    className="btn-ghost btn-sm"
                    disabled={!canEdit}
                    onClick={() => setBrand((b) => ({ ...b, heroBg: '', heroAccent: '', heroBanner: '' }))}
                  >
                    Use default indigo
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {HERO_COLOR_PRESETS.map((p) => {
                  const active = (brand.heroBg || '#170f42').toLowerCase() === p.bg.toLowerCase();
                  return (
                    <button
                      key={p.label}
                      type="button"
                      disabled={!canEdit}
                      onClick={() => setBrand((b) => ({ ...b, heroBg: p.bg, heroAccent: p.accent }))}
                      className={cx(
                        'p-2 rounded-[10px] border text-left cursor-pointer transition-colors flex items-center gap-2',
                        active ? 'border-pine-600 bg-surface-elevated' : 'border-line hover:bg-surface-elevated/60',
                      )}
                    >
                      <span
                        className="w-6 h-6 rounded-[7px] shrink-0 border border-black/15 flex items-end justify-end p-0.5"
                        style={{ background: p.bg }}
                      >
                        <i className="w-2 h-2 rounded-full" style={{ background: p.accent }} />
                      </span>
                      <span className="text-[11px] font-medium text-ink truncate">{p.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-2 h-9 px-3 rounded-[9px] border border-line bg-surface-elevated text-[11.5px] text-ink-soft cursor-pointer">
                  <input
                    type="color"
                    disabled={!canEdit}
                    value={brand.heroBg || '#170f42'}
                    onChange={(e) => setBrand((b) => ({ ...b, heroBg: e.target.value }))}
                    className="w-4 h-4 border-0 bg-transparent p-0 cursor-pointer"
                  />
                  <span>Panel: <strong className="font-mono text-ink">{(brand.heroBg || '#170f42').toUpperCase()}</strong></span>
                </label>

                <label className="inline-flex items-center gap-2 h-9 px-3 rounded-[9px] border border-line bg-surface-elevated text-[11.5px] text-ink-soft cursor-pointer">
                  <input
                    type="color"
                    disabled={!canEdit}
                    value={brand.heroAccent || '#05e1f7'}
                    onChange={(e) => setBrand((b) => ({ ...b, heroAccent: e.target.value }))}
                    className="w-4 h-4 border-0 bg-transparent p-0 cursor-pointer"
                  />
                  <span>Button: <strong className="font-mono text-ink">{(brand.heroAccent || '#05e1f7').toUpperCase()}</strong></span>
                </label>

                <label className={cx('btn-ghost btn-sm cursor-pointer !h-9', !canEdit && 'opacity-50 pointer-events-none')}>
                  <span>{brand.heroBanner ? 'Replace banner' : 'Optional hero banner'}</span>
                  <input
                    type="file"
                    accept={LOGO_MIME_TYPES.join(',')}
                    className="sr-only"
                    disabled={!canEdit}
                    onChange={(e) => { openCropForFile(e.target.files?.[0], 'banner'); e.currentTarget.value = ''; }}
                  />
                </label>
                {brand.heroBanner && (
                  <button
                    type="button"
                    className="btn-ghost btn-sm !text-clay-600"
                    disabled={!canEdit}
                    onClick={() => setBrand((b) => ({ ...b, heroBanner: '' }))}
                  >
                    Remove banner
                  </button>
                )}
              </div>
            </div>

            {/* Strategic Logo Placements */}
            <div className="pt-3 border-t border-line-soft space-y-2.5">
              <p className="text-[12.5px] font-semibold text-ink">Strategic logo placement</p>
              <div className="grid sm:grid-cols-2 gap-2.5">
                {([
                  ['home', 'Home page & hero card', 'Prominent mark beside workspace greeting'],
                  ['signIn', 'Welcome back sign-in', 'Shown to staff before signing in'],
                  ['header', 'Workspace top header', 'Compact crest beside org name'],
                  ['lock', 'Screen lock overlay', 'Shown when device is locked'],
                  ['reports', 'Compiled reports letterhead', 'Official mark on exported reports'],
                ] as [keyof OrgBranding['placements'], string, string][]).map(([keyName, lbl, desc]) => (
                  <div key={keyName} className="flex items-center justify-between gap-2 p-2.5 rounded-[10px] border border-line bg-surface-elevated/35">
                    <div className="min-w-0">
                      <p className="text-[12px] font-medium text-ink truncate">{lbl}</p>
                      <p className="text-[10.5px] text-ink-faint truncate">{desc}</p>
                    </div>
                    <Toggle
                      checked={brand.placements[keyName] !== false}
                      disabled={!canEdit}
                      onChange={(v) => setBrand((b) => ({ ...b, placements: { ...b.placements, [keyName]: v } }))}
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button type="button" className="btn-primary" disabled={!canEdit} onClick={applyBranding}>
                Save &amp; apply branding
              </button>
              <button type="button" className="btn-ghost" disabled={!canEdit} onClick={resetBranding}>
                Reset to default
              </button>
            </div>
          </div>

          {/* Live Compact Preview (Home Hero + Header + Lock/Sign-in) */}
          <div className="space-y-3">
            <div
              className="rounded-2xl border border-line p-5 flex flex-col justify-between gap-5 relative overflow-hidden min-h-[250px]"
              style={{ background: buildHeroGradient(previewHeroBg) }}
            >
              {brand.heroBanner && (
                <>
                  <img src={brand.heroBanner} alt="" aria-hidden="true" className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-35" />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0"
                    style={{ background: `linear-gradient(125deg, ${previewHeroBg}e0 0%, ${previewHeroBg}a8 65%, ${previewHeroBg}cc 100%)` }}
                  />
                </>
              )}
              <div className="relative z-10 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-10 h-10 rounded-xl bg-white grid place-items-center overflow-hidden shrink-0 font-display font-extrabold text-[13px] shadow-sm" style={{ color: brand.accent }}>
                    {brand.logo ? <img src={brand.logo} alt="" className="w-full h-full object-contain p-1" /> : brandInitials(previewName)}
                  </span>
                  <div className="min-w-0">
                    <p className="font-mono text-[9px] tracking-[0.12em] uppercase truncate" style={{ color: previewHeroAccent }}>{previewName}</p>
                    <p className={cx('text-[10.5px] truncate', previewHeroLight ? 'text-[#2c3442]/70' : 'text-white/70')}>Home hero preview</p>
                  </div>
                </div>
                <span className={cx('font-mono text-[9px]', previewHeroLight ? 'text-[#2c3442]/55' : 'text-white/55')}>LIVE</span>
              </div>
              <div className="relative z-10">
                <p className={cx('font-editorial font-medium text-[26px] leading-[1.06] tracking-[-0.03em]', previewHeroLight ? 'text-[#121622]' : 'text-white')}>
                  Clarity first.<br />Then everything moves.
                </p>
                <p className={cx('text-[11px] mt-2', previewHeroLight ? 'text-[#283040]/80' : 'text-white/75')}>
                  {brand.desc || 'Your organisation colour and logo flow across your workspace.'}
                </p>
              </div>
              <div className="relative z-10 flex items-center gap-2">
                <span
                  className="px-3 py-1.5 rounded-lg text-[10.5px] font-bold"
                  style={{ background: previewHeroAccent, color: isLightColor(previewHeroAccent) ? '#09202b' : '#ffffff' }}
                >
                  Review priorities ↗
                </span>
                <span className={cx('px-2.5 py-1.5 rounded-lg text-[10.5px] border', previewHeroLight ? 'border-black/15 text-[#121622]' : 'border-white/25 text-white')}>
                  My worklist
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-line bg-card p-3.5 space-y-2">
              <p className="text-[10px] font-mono uppercase tracking-[0.12em] text-ink-faint">Header &amp; report letterhead</p>
              <div className="flex items-center gap-2.5 pb-2 border-b border-line-soft">
                <span className="w-7 h-7 rounded-lg bg-surface-elevated border border-line grid place-items-center overflow-hidden shrink-0 text-[10px] font-bold" style={{ color: brand.accent }}>
                  {brand.logo ? <img src={brand.logo} alt="" className="w-full h-full object-contain p-0.5" /> : brandInitials(previewName)}
                </span>
                <div className="min-w-0">
                  <p className="text-[12.5px] font-semibold text-ink truncate">{previewName}</p>
                  <p className="text-[10px] text-ink-faint truncate">{brand.desc || 'Official institutional workspace'}</p>
                </div>
              </div>
              <p className="text-[10.5px] text-ink-faint">
                Active in {Object.values(brand.placements).filter((v) => v !== false).length} of 5 strategic placements.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Interactive Image & Logo Cropper */}
      <ImageCropperModal
        open={Boolean(cropState)}
        src={cropState?.src ?? ''}
        title={cropState?.target === 'banner' ? 'Crop hero banner image' : 'Crop organisation logo'}
        defaultPreset={cropState?.preset ?? 'square'}
        allowPresets={cropState?.target === 'banner' ? ['banner'] : ['square', 'wide', 'circle']}
        defaultBg={cropState?.target === 'banner' ? 'dark' : 'transparent'}
        onCancel={() => setCropState(null)}
        onApply={(cropped) => {
          if (cropState?.target === 'banner') setBrand((b) => ({ ...b, heroBanner: cropped }));
          else setBrand((b) => ({ ...b, logo: cropped }));
          setCropState(null);
          toast(cropState?.target === 'banner' ? 'Banner cropped. Click Save & apply branding.' : 'Logo cropped. Click Save & apply branding.');
        }}
      />

      <div className="grid lg:grid-cols-3 gap-4">
        <div className="card p-4 lg:col-span-2">
          <p className="label">Organisation profile</p>
          <div className="grid sm:grid-cols-2 gap-3 mt-1">
            <Field label="Name" req><input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
            <Field label="Type">
              <select className="input" disabled={BACKEND_MODE} title={BACKEND_MODE ? 'The organisation type sets the workspace template and is fixed after registration' : undefined} value={f.type} onChange={(e) => setF({ ...f, type: e.target.value as typeof f.type })}>
                {['Government', 'University', 'Polytechnic', 'College', 'School', 'NGO', 'Private Company', 'Association', 'Hospital', 'Religious Organisation', 'Other'].map((t) => <option key={t}>{t}</option>)}
              </select>
            </Field>
            <Field label="Logo initials"><input className="input !w-24 uppercase font-display font-bold" maxLength={2} value={f.logoInitials} onChange={(e) => setF({ ...f, logoInitials: e.target.value.toUpperCase() })} /></Field>
            <Field label="Official email"><input className="input" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
            <div className="sm:col-span-2"><Field label="Address"><input className="input" value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} /></Field></div>
            <Field label="Telephone"><input className="input" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
          </div>
          <button className="btn-primary mt-4" disabled={!canEdit} onClick={() => updateOrg({ ...f, refPrefix: f.refPrefix || org.refPrefix })}>Save settings</button>
        </div>
        <div className="card p-4">
          <p className="label">Reference-number format</p>
          <div className="flex items-center gap-2 mt-1">
            <input className="input !w-28 ref !text-[15px] tracking-widest uppercase" maxLength={5} value={f.refPrefix}
              onChange={(e) => setF({ ...f, refPrefix: e.target.value.toUpperCase().replace(/[^A-Z]/g, '') })} />
            <span className="text-[12px] text-ink-faint">/ DEPT / {year} / SEQ</span>
          </div>
          <div className="mt-3 border border-brass-300 bg-brass-50 rounded-md px-3.5 py-2.5">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-brass-700">Next administration entry</p>
            <p className="ref text-[16px] font-semibold text-ink mt-0.5">{f.refPrefix || 'ORG'}/ADM/{year}/{pad(nextSeq)}</p>
          </div>
          <p className="text-[11.5px] text-ink-faint mt-2.5 leading-relaxed">Sequences are kept per kind, department and year. Duplicate reference numbers are structurally impossible.</p>
          <button className="btn-ghost mt-3 w-full" disabled={!canEdit} onClick={() => updateOrg({ refPrefix: f.refPrefix || org.refPrefix })}>Apply prefix</button>
        </div>
      </div>
    </div>
  );
}

/* ── workflow ────────────────────────────────────────────────────────── */
function WorkflowTab() {
  const { org, canUser, updateOrg, toast } = useStore();
  const [chain, setChain] = useState<Role[]>(org?.approvalChain ?? []);
  if (!org) return null;
  const addable = (['Department Head', 'Executive', 'Organisation Admin', 'Records Officer'] as Role[]).filter((r) => !chain.includes(r));
  return (
    <div className="card p-4 max-w-2xl">
      <p className="label flex items-center gap-1.5"><IcStamp size={12} /> Sequential approval chain</p>
      <p className="text-[12.5px] text-ink-soft mb-3">Memos and controlled documents move through these steps in order. Every decision is recorded with the deciding officer and timestamp.</p>
      <ol className="space-y-2">
        {chain.map((r, i) => (
          <li key={r} className="flex items-center gap-3 border border-line rounded-md px-3 py-2.5 bg-card">
            <span className="w-6 h-6 rounded-full bg-pine-900 text-brass-400 font-display font-bold text-[11px] flex items-center justify-center">{i + 1}</span>
            <span className="flex-1 text-[13.5px] font-medium text-ink">{r}</span>
            <Chip meta={{ label: 'Sequential', chip: 'bg-line-soft text-ink-faint', dot: 'bg-ink-faint' }} />
            <button className="btn-ghost btn-sm !px-1.5" disabled={!canUser('manageOrg')} onClick={() => setChain((c) => c.filter((x) => x !== r))} aria-label={`Remove ${r}`}><IcX size={13} /></button>
          </li>
        ))}
      </ol>
      {addable.length > 0 && (
        <button className="btn-ghost mt-3" disabled={!canUser('manageOrg')} onClick={() => setChain((c) => [...c, addable[0]])}><IcPlus size={13} /> Add step ({addable[0]})</button>
      )}
      <div className="flex gap-2 mt-4">
        <button className="btn-primary" disabled={!canUser('manageOrg')} onClick={() => { updateOrg({ approvalChain: chain }); }}>Save workflow</button>
        <button className="btn-ghost" onClick={() => { setChain(org.approvalChain); toast('Reverted to saved workflow', 'info'); }}>Revert</button>
      </div>
    </div>
  );
}

/* ── notifications ───────────────────────────────────────────────────── */
function NotifTab() {
  const { org, canUser, setNotificationPrefs } = useStore();
  const [prefs, setPrefs] = useState(org?.notificationPrefs ?? []);
  if (!org) return null;
  const set = (cat: string, key: 'inApp' | 'email' | 'browser', v: boolean) =>
    setPrefs((p) => p.map((x) => (x.category === cat ? { ...x, [key]: v } : x)));
  return (
    <>
    <div className="card p-4 max-w-2xl">
      <p className="label">Notification channels by category</p>
      <p className="text-[12.5px] text-ink-soft mb-3">In-app delivery is live in this demo. Email dispatch uses the configured transactional provider; SMS & WhatsApp channels are provider-ready.</p>
      <table className="w-full">
        <thead><tr><th className="th">Category</th><th className="th text-center">In-app</th><th className="th text-center">Email</th><th className="th text-center">Browser</th></tr></thead>
        <tbody>
          {prefs.map((p) => (
            <tr key={p.category}>
              <td className="td font-medium text-ink">{p.category}</td>
              {(['inApp', 'email', 'browser'] as const).map((k) => (
                <td key={k} className="td text-center">
                  <span className="inline-flex justify-center"><Toggle checked={p[k]} disabled={!canUser('manageOrg')} onChange={(v) => set(p.category, k, v)} /></span>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <button className="btn-primary mt-4" disabled={!canUser('manageOrg')} onClick={() => setNotificationPrefs(prefs)}>Save preferences</button>
    </div>
    <DeliveryPolicy />
    </>
  );
}

/* ── audit ───────────────────────────────────────────────────────────── */
function AuditTab() {
  const { db, me } = useStore();
  const [q, setQ] = useState('');
  const [type, setType] = useState('');
  const rows = useMemo(() => {
    const qq = q.trim().toLowerCase();
    return db.audit
      .filter((a) => a.orgId === me?.orgId)
      .filter((a) => !type || a.recordType === type)
      .filter((a) => !qq || [a.userName, a.action, a.target, a.recordType].some((s) => s.toLowerCase().includes(qq)))
      .slice(0, 120);
  }, [db.audit, me, q, type]);
  const types = Array.from(new Set(db.audit.filter((a) => a.orgId === me?.orgId).map((a) => a.recordType))).sort();
  return (
    <div>
      <div className="card p-3 mb-4 flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-faint"><IcSearch size={14} /></span>
          <input className="input !pl-8" placeholder="Search the audit trail…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <select className="input !w-auto" value={type} onChange={(e) => setType(e.target.value)}>
          <option value="">All record types</option>{types.map((t) => <option key={t}>{t}</option>)}
        </select>
        <span className="ref text-ink-faint ml-auto">{rows.length} entries (capped view)</span>
      </div>
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px]">
            <thead><tr><th className="th">When</th><th className="th">Officer</th><th className="th">Action</th><th className="th">Record</th><th className="th">Result</th></tr></thead>
            <tbody>
              {rows.map((a) => (
                <tr key={a.id}>
                  <td className="td whitespace-nowrap"><span className="ref text-ink-soft">{fmtDateTime(a.at)}</span><span className="block text-[10px] text-ink-faint">{relTime(a.at)}</span></td>
                  <td className="td whitespace-nowrap font-medium text-ink">{a.userName}</td>
                  <td className="td text-ink-soft">{a.action}</td>
                  <td className="td min-w-[220px]"><span className="text-ink truncate block max-w-[340px]">{a.target}</span><span className="chip bg-line-soft text-ink-faint mt-0.5 capitalize">{a.recordType}</span></td>
                  <td className="td">{a.result === 'success'
                    ? <span className="chip bg-moss-100 text-moss-700"><IcCheck size={11} /> success</span>
                    : <span className="chip bg-clay-100 text-clay-700"><IcAlert size={11} /> denied</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <p className="text-[11.5px] text-ink-faint mt-3 flex items-center gap-1.5"><IcShield size={13} /> Audit entries are append-only. Normal users cannot edit or delete them; administrators can export them for compliance review.</p>
    </div>
  );
}

/* ── danger zone ─────────────────────────────────────────────────────── */
function DangerTab() {
  const { resetDemo } = useStore();
  const [ask, setAsk] = useState(false);
  return (
    <div className="card p-4 max-w-2xl border-clay-100">
      <p className="label text-clay-600">Demo data controls</p>
      <p className="text-[13px] text-ink-soft leading-relaxed">
        This workspace persists entirely in your browser. Restoring demo data rebuilds the Cortexa Demo Foundation
        tenant — correspondence, matters, documents, meetings, tasks and the audit trail — to its original state.
        Organisations you onboarded are removed.
      </p>
      <button className="btn-danger mt-4" onClick={() => setAsk(true)}>Restore original demo data</button>
      <Confirm open={ask} onClose={() => setAsk(false)} title="Restore demo data?" confirmLabel="Restore demo data"
        body="All changes in this browser — new registrations, uploads, decisions and onboarded organisations — will be replaced with the original demo tenant. This cannot be undone."
        onConfirm={resetDemo} />
    </div>
  );
}

/* ── AI seats ─────────────────────────────────────────────────────────── */
function AISeatsTab() {
  const { users, org, aiSeatsUsed, setUserAI, canUser } = useStore();
  const seats = org?.aiSeats ?? 0;
  const pct = seats > 0 ? Math.min(100, (aiSeatsUsed / seats) * 100) : 0;
  return (
    <div>
      <div className="card p-4 mb-4 max-w-2xl">
        <div className="flex items-center gap-2 mb-1.5">
          <IcSpark size={16} className="text-brass-500" />
          <span className="font-semibold text-[13px] text-ink">AI Assistant seats</span>
          <span className="ml-auto ref text-ink-faint">{aiSeatsUsed} / {seats} allocated</span>
        </div>
        <div className="h-2 rounded-full bg-line-soft overflow-hidden">
          <div className="h-full rounded-full bg-brass-500 transition-all duration-700" style={{ width: `${pct}%` }} />
        </div>
        <p className="text-[11px] text-ink-faint mt-1.5 leading-relaxed">
          Seats are plan-configurable and enforced server-side. Granting access beyond the allocation is rejected at the
          service layer, not hidden in the UI. The assistant only ever answers from records the member's role may already read.
        </p>
      </div>
      <div className="card overflow-hidden max-w-2xl">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[480px]">
            <thead><tr><th className="th">Member</th><th className="th">Role</th><th className="th">AI access</th></tr></thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className={cx(!u.active && 'opacity-55')}>
                  <td className="td">
                    <span className="flex items-center gap-2.5">
                      <Avatar name={u.name} color={u.color} size={26} />
                      <span className="min-w-0">
                        <span className="block text-[13px] font-medium text-ink truncate">{u.name}</span>
                        <span className="block text-[11px] text-ink-faint truncate">{u.email}</span>
                      </span>
                    </span>
                  </td>
                  <td className="td"><RoleBadge role={u.role} /></td>
                  <td className="td">
                    <Toggle checked={u.aiEnabled} disabled={!canUser('manageUsers') || !u.active} onChange={(v) => setUserAI(u.id, v)} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/* ── modules ──────────────────────────────────────────────────────────── */
const FLAG_META: Record<FlagKey, { label: string; desc: string }> = {
  finance: { label: 'Finance & Budgets', desc: 'Income, expenditure, budgets and vendor invoices.' },
  assets: { label: 'Asset Register', desc: 'Institutional asset tracking and disposal.' },
  announcements: { label: 'Announcements', desc: 'Organisation-wide circulars and notices.' },
  deadlines: { label: 'Deadlines Engine', desc: 'Cross-register deadline and reminder roll-up.' },
  ai: { label: 'AI Assistant', desc: 'Natural-language queries over the register.' },
  hr: { label: 'Human Resources', desc: 'Staff records, leave and recruitment pipelines.' },
  procurement: { label: 'Procurement', desc: 'Tenders, quotations and award workflows.' },
  projects: { label: 'Projects', desc: 'Programme and project delivery tracking.' },
  board: { label: 'Board & Governance', desc: 'Board papers, resolutions and governance records.' },
};

function ModulesTab() {
  const { org, setFlags, canUser } = useStore();
  const flags = org?.flags;
  if (!flags) return null;
  return (
    <div>
      <p className="text-[12.5px] text-ink-soft max-w-2xl mb-4">
        Switch institutional modules on or off for this workspace. Changes apply immediately to every member and are
        written to the audit trail. Modules you switch off are hidden from navigation but their records are retained.
      </p>
      <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3 max-w-5xl">
        {ALL_FLAGS.map((k) => (
          <div key={k} className={cx('card p-4 flex items-start gap-3 transition-opacity', !flags[k] && 'opacity-70')}>
            <div className="flex-1 min-w-0">
              <p className="text-[13px] font-semibold text-ink">{FLAG_META[k].label}</p>
              <p className="text-[11.5px] text-ink-faint mt-0.5 leading-relaxed">{FLAG_META[k].desc}</p>
            </div>
            <Toggle checked={flags[k]} disabled={!canUser('manageOrg')} onChange={(v) => setFlags({ [k]: v } as Partial<import('../lib/types').FeatureFlags>)} />
          </div>
        ))}
      </div>
    </div>
  );
}

/* ── security monitoring ──────────────────────────────────────────────── */
function SecurityTab() {
  const { db, me, users, securityLog, revokeSession } = useStore();
  const now = Date.now();
  const sessions = db.sessions.filter((s) => users.some((u) => u.id === s.userId));
  const locked = Object.entries(db.security.loginAttempts).filter(([, v]) => v.lockedUntil > now);
  const otpPending = Object.values(db.security.otp).filter((o) => o.expiresAt > now);

  const Stat = ({ label, value, tone }: { label: string; value: number; tone?: 'clay' | 'brass' }) => (
    <div className="card p-3.5">
      <p className={cx('font-display font-extrabold text-[22px] leading-none', tone === 'clay' ? 'text-clay-600' : tone === 'brass' ? 'text-brass-600' : 'text-pine-700')}>{value}</p>
      <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-faint mt-1">{label}</p>
    </div>
  );

  return (
    <div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
        <Stat label="Active sessions" value={sessions.length} />
        <Stat label="Locked sign-ins" value={locked.length} tone={locked.length ? 'clay' : undefined} />
        <Stat label="Open OTP codes" value={otpPending.length} tone={otpPending.length ? 'brass' : undefined} />
        <Stat label="Security events" value={securityLog.length} />
      </div>

      <div className="grid lg:grid-cols-2 gap-4">
        <div className="card overflow-hidden">
          <div className="px-4 pt-3.5 pb-2.5 border-b border-line-soft flex items-center gap-2">
            <IcLock size={15} className="text-pine-600" />
            <h3 className="font-display font-bold text-[14px] text-ink">Live sessions</h3>
          </div>
          <div className="divide-y divide-line-soft">
            {sessions.length === 0 && <p className="px-4 py-5 text-[12.5px] text-ink-faint">No active sessions.</p>}
            {sessions.map((s) => {
              const u = users.find((x) => x.id === s.userId);
              const current = s.id === db.session.sessionId;
              return (
                <div key={s.id} className="px-4 py-3 flex items-center gap-3">
                  <Avatar name={u?.name ?? '?'} color={u?.color ?? '#888'} size={26} />
                  <div className="flex-1 min-w-0">
                    <p className="text-[12.5px] font-medium text-ink truncate">
                      {u?.name ?? 'Unknown'}{current && <span className="text-pine-600 font-normal"> · this device</span>}
                    </p>
                    <p className="text-[11px] text-ink-faint truncate">{s.device} · IP {s.ip} · last seen {relTime(new Date(s.lastSeen).toISOString())}</p>
                  </div>
                  {!current && (
                    <button className="btn-ghost btn-sm !text-clay-600" onClick={() => revokeSession(s.id)}><IcLogout size={12} /> Revoke</button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="card overflow-hidden">
          <div className="px-4 pt-3.5 pb-2.5 border-b border-line-soft flex items-center gap-2">
            <IcShield size={15} className="text-pine-600" />
            <h3 className="font-display font-bold text-[14px] text-ink">Recent security events</h3>
          </div>
          <div className="divide-y divide-line-soft max-h-[420px] overflow-y-auto">
            {securityLog.length === 0 && <p className="px-4 py-5 text-[12.5px] text-ink-faint">No security events recorded yet.</p>}
            {securityLog.map((a) => (
              <div key={a.id} className="px-4 py-2.5">
                <div className="flex items-center gap-2">
                  <span className={cx('chip', a.result === 'success' ? 'bg-moss-100 text-moss-700' : a.result === 'denied' ? 'bg-clay-100 text-clay-700' : 'bg-line-soft text-ink-faint')}>
                    {a.result === 'success' ? <IcCheck size={10} /> : <IcAlert size={10} />} {a.result}
                  </span>
                  <span className="ml-auto text-[10.5px] font-mono text-ink-faint">{relTime(a.at)}</span>
                </div>
                <p className="text-[12.5px] text-ink mt-1 leading-snug">{a.action}</p>
                <p className="text-[11px] text-ink-faint truncate">{a.target}{a.userName ? ` · ${a.userName}` : ''}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      <p className="text-[11.5px] text-ink-faint mt-3 flex items-center gap-1.5">
        <IcShield size={13} /> Verification codes are stored only as salted digests, expire after 10 minutes and are limited to 5 attempts. Sign-in failures use progressive lockouts.
      </p>
    </div>
  );
}


/* ── offboarding ─────────────────────────────────────────────────────── */
function OffboardModal({ userId, onClose }: { userId: string; onClose: () => void }) {
  const { users, offboardPreview, offboardUser } = useStore();
  const u = users.find((x) => x.id === userId);
  const pre = useMemo(() => offboardPreview(userId), [offboardPreview, userId]);
  const [succ, setSucc] = useState('');
  const [reason, setReason] = useState('');
  const [err, setErr] = useState('');
  if (!u) return null;
  const go = async () => { const r = await offboardUser(userId, succ, reason); if (!r.ok) setErr(r.error ?? 'Could not offboard.'); else onClose(); };
  return (
    <Modal open onClose={onClose} title={`Offboard ${u.name}`} subtitle="The account is suspended, sessions end, and the work moves to a named successor. Nothing is deleted."
      footer={<><button className="btn-ghost" onClick={onClose}>Cancel</button><button className="btn-danger" disabled={!succ || !reason.trim()} onClick={go}>Offboard and hand over</button></>}>
      <ul className="text-[12.5px] text-ink-soft space-y-1 mb-3" aria-label="What will move">
        <li><b className="text-ink">{pre.tasks}</b> open task{pre.tasks === 1 ? '' : 's'}</li>
        <li><b className="text-ink">{pre.documents}</b> document{pre.documents === 1 ? '' : 's'} on their desk</li>
        <li><b className="text-ink">{pre.owned}</b> document{pre.owned === 1 ? '' : 's'} they own</li>
        <li><b className="text-ink">{pre.delegations}</b> delegation{pre.delegations === 1 ? '' : 's'} that will end</li>
        <li><b className="text-ink">{pre.sessions}</b> signed-in session{pre.sessions === 1 ? '' : 's'} that will be revoked</li>
        <li><b className="text-clay-700">{pre.chatRooms}</b> Office Chat &amp; Connect room{pre.chatRooms === 1 ? '' : 's'} they will be removed from immediately</li>
        <li><b className="text-clay-700">{pre.tokens}</b> active access token{pre.tokens === 1 ? '' : 's'} that will be revoked</li>
      </ul>
      <div className="space-y-3">
        <Field label="Successor" req>
          <select className="input" value={succ} onChange={(e) => setSucc(e.target.value)}>
            <option value="">Choose who takes over…</option>
            {users.filter((x) => x.active && x.id !== userId).map((x) => <option key={x.id} value={x.id}>{x.name}, {x.title}</option>)}
          </select>
        </Field>
        <Field label="Reason (kept in the audit trail)" req><textarea className="textarea" rows={2} maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
        {err && <p role="alert" className="text-[12px] text-clay-700">{err}</p>}
      </div>
    </Modal>
  );
}

/* ── delegation ──────────────────────────────────────────────────────── */
const GRANT_LABEL: Record<string, string> = {
  APPROVE_EXECUTIVE_DOCUMENT: 'Decide approvals on their behalf',
  VIEW_EXECUTIVE_CORRESPONDENCE: 'View executive correspondence',
  MANAGE_EXECUTIVE_CALENDAR: 'Manage calendar',
  MANAGE_EXECUTIVE_MEETINGS: 'Manage meetings',
  PREPARE_EXECUTIVE_REPORT: 'Prepare reports',
  MANAGE_EXECUTIVE_TASKS: 'Manage tasks',
  CREATE_EXECUTIVE_DRAFT: 'Create drafts',
};
function DelegationTab() {
  const { backend } = useStore();
  return backend ? <ApprovalDelegation /> : <DemoDelegationTab />;
}
function DemoDelegationTab() {
  const { db, me, users, createDelegation, revokeDelegation } = useStore();
  const execs = db.executives.filter((e) => e.orgId === me?.orgId);
  const [exId, setExId] = useState(execs[0]?.id ?? '');
  const [to, setTo] = useState('');
  const [days, setDays] = useState(7);
  const [grants, setGrants] = useState<string[]>([]);
  const [err, setErr] = useState('');
  const list = db.delegations.filter((d) => d.orgId === me?.orgId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const now = Date.now();
  const state = (d: typeof list[number]) => d.revoked ? 'Revoked' : d.expiresAt && Date.parse(d.expiresAt) <= now ? 'Expired' : 'Active';
  const submit = () => {
    const r = createDelegation({ executiveId: exId, delegateUserId: to, grants: grants as never, days });
    if (!r.ok) setErr(r.error ?? 'Could not delegate.'); else { setErr(''); setGrants([]); setTo(''); }
  };
  return (
    <div className="grid lg:grid-cols-2 gap-4 items-start">
      <div className="card p-4 space-y-3">
        <h3 className="font-display font-bold text-[14px]">Delegate authority for a limited time</h3>
        <p className="text-[12px] text-ink-soft">Each delegation names what is handed over and when it ends. The delegate keeps their own security clearance, and every decision they make for the executive is marked as made on their behalf.</p>
        <Field label="Executive office"><select className="input" value={exId} onChange={(e) => setExId(e.target.value)}>{execs.map((e) => <option key={e.id} value={e.id}>{e.title}, {users.find((u) => u.id === e.userId)?.name}</option>)}</select></Field>
        <Field label="Delegate to" req><select className="input" value={to} onChange={(e) => setTo(e.target.value)}><option value="">Choose a person…</option>{users.filter((u) => u.active && u.id !== execs.find((e) => e.id === exId)?.userId).map((u) => <option key={u.id} value={u.id}>{u.name}, {u.title}</option>)}</select></Field>
        <Field label="Lasts (days, 1 to 90)"><input type="number" min={1} max={90} className="input" value={days} onChange={(e) => setDays(Number(e.target.value))} /></Field>
        <fieldset><legend className="label">What is delegated</legend>
          {Object.entries(GRANT_LABEL).map(([k, v]) => (
            <label key={k} className="flex items-center gap-2 text-[12.5px] py-1 cursor-pointer"><input type="checkbox" checked={grants.includes(k)} onChange={(e) => setGrants(e.target.checked ? [...grants, k] : grants.filter((x) => x !== k))} /> {v}</label>
          ))}
        </fieldset>
        {err && <p role="alert" className="text-[12px] text-clay-700">{err}</p>}
        <button className="btn-primary" onClick={submit} disabled={!exId || !to || !grants.length}>Record delegation</button>
      </div>
      <div className="card overflow-hidden">
        <h3 className="font-display font-bold text-[14px] px-4 py-3">Delegations</h3>
        {list.length === 0 ? <p className="px-4 pb-4 text-[12.5px] text-ink-faint">No delegations yet.</p> : (
          <ul>{list.map((d) => {
            const st = state(d); const ex = db.executives.find((e) => e.id === d.executiveId);
            return (
              <li key={d.id} className="px-4 py-3 border-t border-line-soft flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-semibold text-ink truncate">{users.find((u) => u.id === d.delegateUserId)?.name} <span className="font-normal text-ink-faint">for {ex?.title}</span></p>
                  <p className="text-[11.5px] text-ink-faint">{d.grants.map((g) => GRANT_LABEL[g] ?? g.toLowerCase().replace(/_/g, ' ')).join(', ')}</p>
                  <p className="text-[11px] text-ink-faint mt-0.5">{d.expiresAt ? `Until ${new Date(d.expiresAt).toLocaleDateString('en-GB')}` : 'No end date (open-ended, review it)'}</p>
                </div>
                <span className={cx('chip', st === 'Active' ? 'bg-moss-100 text-moss-700' : 'bg-line-soft text-ink-soft')}>{st}</span>
                {st === 'Active' && <button className="btn-ghost btn-sm !text-clay-600" onClick={() => revokeDelegation(d.id)}>Revoke</button>}
              </li>
            );
          })}</ul>
        )}
      </div>
    </div>
  );
}
