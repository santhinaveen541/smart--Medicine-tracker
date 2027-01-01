import { useState, type FormEvent } from 'react';
import { Plus, Save, Shield, Trash2 } from 'lucide-react';
import type {
  ActivityLogRecord,
  MedicineCategory,
  UserProfile,
} from '../types/meditrack';
import { formatDisplayDate } from '../utils/inventoryLogic';

interface AdminPanelViewProps {
  currentUser: UserProfile;
  users: UserProfile[];
  categories: MedicineCategory[];
  activityLogs: ActivityLogRecord[];
  onUpdateUser: (id: number, payload: { role: 'admin' | 'pharmacist' | 'staff'; isActive: boolean }) => Promise<void>;
  onCreateCategory: (name: string, description: string) => Promise<void>;
  onDeleteCategory: (id: number) => Promise<void>;
}

export function AdminPanelView({
  currentUser,
  users,
  categories,
  activityLogs,
  onUpdateUser,
  onCreateCategory,
  onDeleteCategory,
}: AdminPanelViewProps) {
  const [tab, setTab] = useState<'users' | 'categories' | 'logs'>('users');
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [catError, setCatError] = useState<string | null>(null);
  const [savingCat, setSavingCat] = useState(false);

  const isAdmin = currentUser.role === 'admin';

  const handleAddCategory = async (e: FormEvent) => {
    e.preventDefault();
    setCatError(null);
    if (catName.trim().length < 2) {
      setCatError('Enter a category name of at least 2 characters.');
      return;
    }
    setSavingCat(true);
    try {
      await onCreateCategory(catName.trim(), catDesc.trim());
      setCatName('');
      setCatDesc('');
    } catch (err) {
      setCatError(err instanceof Error ? err.message : 'Unable to add category.');
    } finally {
      setSavingCat(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-slate-200/80 bg-white/80 p-1">
        {[
          { id: 'users' as const, label: `Users & Roles (${users.length})` },
          { id: 'categories' as const, label: `Medicine Categories (${categories.length})` },
          { id: 'logs' as const, label: `Activity Logs (${activityLogs.length})` },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              tab === item.id ? 'bg-[#2563EB] text-white' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'users' && (
        <div className="glass-surface overflow-hidden rounded-xl">
          <div className="border-b border-slate-200/80 px-5 py-4">
            <h2 className="font-display text-base font-semibold text-slate-900">
              User Accounts &amp; Role Management
            </h2>
            <p className="text-xs text-slate-500">
              Assign Admin, Pharmacist, or Staff read-only permissions across MediTrack modules.
            </p>
          </div>
          {!isAdmin ? (
            <div className="px-6 py-10 text-sm text-slate-600">
              Administrator role is required to view and edit user access permissions.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200/80 bg-slate-50/70 text-xs font-semibold text-slate-600">
                    <th className="px-5 py-3">User</th>
                    <th className="px-4 py-3">Department</th>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-5 py-3 text-right">Joined</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white/75">
                  {users.map((u) => (
                    <tr key={u.id}>
                      <td className="px-5 py-3.5">
                        <p className="font-semibold text-slate-900">
                          {u.fullName} {u.id === currentUser.id ? '(You)' : ''}
                        </p>
                        <p className="text-xs text-slate-500">
                          {u.username ? `@${u.username} · ` : ''}
                          {u.email}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-600">{u.department}</td>
                      <td className="px-4 py-3.5">
                        <select
                          aria-label={`Role for ${u.email}`}
                          value={u.role}
                          onChange={(e) =>
                            void onUpdateUser(u.id, {
                              role: e.target.value as 'admin' | 'pharmacist' | 'staff',
                              isActive: u.isActive,
                            })
                          }
                          className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium"
                        >
                          <option value="admin">Admin</option>
                          <option value="pharmacist">Pharmacist</option>
                          <option value="staff">Staff (Read-Only)</option>
                        </select>
                      </td>
                      <td className="px-4 py-3.5">
                        <button
                          type="button"
                          disabled={u.id === currentUser.id}
                          onClick={() =>
                            void onUpdateUser(u.id, {
                              role: u.role,
                              isActive: !u.isActive,
                            })
                          }
                          className={`rounded-md px-2.5 py-1 text-xs font-semibold disabled:opacity-50 ${
                            u.isActive
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {u.isActive ? 'Active' : 'Inactive'}
                        </button>
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono text-xs text-slate-500 whitespace-nowrap">
                        {formatDisplayDate(u.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'categories' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form onSubmit={handleAddCategory} className="glass-surface rounded-xl p-5 space-y-4 lg:col-span-4 h-fit">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Add Category
            </h2>
            {catError && (
              <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {catError}
              </div>
            )}
            <div>
              <label htmlFor="cat-name" className="block text-xs font-semibold text-slate-700 mb-1">
                Category Name *
              </label>
              <input
                id="cat-name"
                type="text"
                required
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                placeholder="e.g., Dermatology"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="cat-desc" className="block text-xs font-semibold text-slate-700 mb-1">
                Description
              </label>
              <textarea
                id="cat-desc"
                rows={3}
                value={catDesc}
                onChange={(e) => setCatDesc(e.target.value)}
                placeholder="Therapeutic class overview..."
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={savingCat || (currentUser.role === 'staff')}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#2563EB] px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>{savingCat ? 'Adding...' : 'Create Category'}</span>
            </button>
          </form>

          <div className="glass-surface overflow-hidden rounded-xl lg:col-span-8">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200/80 bg-slate-50/70 text-xs font-semibold text-slate-600">
                    <th className="px-5 py-3">Category</th>
                    <th className="px-4 py-3">Description</th>
                    <th className="px-4 py-3 text-right">Medicines</th>
                    {isAdmin && <th className="px-5 py-3 text-right">Remove</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white/75">
                  {categories.map((cat) => (
                    <tr key={cat.id}>
                      <td className="px-5 py-3.5 font-semibold text-slate-900 whitespace-nowrap">
                        {cat.name}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-600">
                        {cat.description || '—'}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono text-xs tabular-nums text-slate-800">
                        {cat.medicineCount ?? 0}
                      </td>
                      {isAdmin && (
                        <td className="px-5 py-3.5 text-right">
                          <button
                            type="button"
                            onClick={() => void onDeleteCategory(cat.id)}
                            disabled={(cat.medicineCount ?? 0) > 0}
                            aria-label={`Delete category ${cat.name}`}
                            title={(cat.medicineCount ?? 0) > 0 ? 'Remove linked medicines first' : 'Delete category'}
                            className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-30"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'logs' && (
        <div className="glass-surface overflow-hidden rounded-xl">
          <div className="border-b border-slate-200/80 px-5 py-4">
            <h2 className="font-display text-base font-semibold text-slate-900">
              System Activity Logs
            </h2>
            <p className="text-xs text-slate-500">Audit trail of inventory mutations, stock updates, and account changes</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200/80 bg-slate-50/70 text-xs font-semibold text-slate-600">
                  <th className="px-5 py-3">Date</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Details</th>
                  <th className="px-5 py-3">User</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white/75">
                {activityLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="px-5 py-3 font-mono text-xs text-slate-500 whitespace-nowrap">
                      {formatDisplayDate(log.createdAt)}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-[#2563EB] whitespace-nowrap">
                      {log.action}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">{log.details}</td>
                    <td className="px-5 py-3 text-xs text-slate-500 whitespace-nowrap">{log.userEmail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

interface SettingsViewProps {
  user: UserProfile;
  onSaveProfile: (payload: { fullName: string; department: string; phone: string }) => Promise<void>;
}

export function SettingsView({ user, onSaveProfile }: SettingsViewProps) {
  const [fullName, setFullName] = useState(user.fullName);
  const [department, setDepartment] = useState(user.department);
  const [phone, setPhone] = useState(user.phone || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (fullName.trim().length < 2) {
      setError('Full name must be at least 2 characters.');
      return;
    }
    setSaving(true);
    try {
      await onSaveProfile({
        fullName: fullName.trim(),
        department: department.trim() || 'Main Pharmacy',
        phone: phone.trim(),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="glass-surface rounded-2xl p-6 sm:p-8">
        <div className="flex flex-wrap items-center gap-5 border-b border-slate-200/80 pb-6">
          <div className="h-16 w-16 overflow-hidden rounded-full border border-slate-200 bg-slate-100 shrink-0">
            {avatarFailed ? (
              <div className="flex h-full w-full items-center justify-center bg-blue-50 font-display text-lg font-bold text-[#2563EB]">
                {user.fullName.slice(0, 2).toUpperCase()}
              </div>
            ) : (
              <img
                src={user.avatarUrl || '/src/assets/images/avatar_pharmacist_admin_1798618779419.jpg'}
                alt={`${user.fullName} profile portrait`}
                referrerPolicy="no-referrer"
                onError={() => setAvatarFailed(true)}
                className="h-full w-full object-cover"
              />
            )}
          </div>
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900">{user.fullName}</h2>
            <p className="text-sm text-slate-500">
              {user.username ? `@${user.username} · ` : ''}
              {user.email}
            </p>
            <p className="mt-1 inline-flex items-center gap-1.5 text-xs font-semibold text-[#2563EB] capitalize">
              <Shield className="h-3.5 w-3.5" aria-hidden="true" />
              {user.role} Access
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          {error && (
            <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="prof-name" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Full Name
              </label>
              <input
                id="prof-name"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm"
              />
            </div>

            <div>
              <label htmlFor="prof-dept" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Department
              </label>
              <input
                id="prof-dept"
                type="text"
                required
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm"
              />
            </div>

            <div>
              <label htmlFor="prof-phone" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Phone Number
              </label>
              <input
                id="prof-phone"
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+1 (555) 000-0000"
                className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Account Email
              </label>
              <input
                type="email"
                readOnly
                value={user.email}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-500"
              />
            </div>
          </div>

          <div className="flex justify-end pt-3">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
            >
              <Save className="h-4 w-4" aria-hidden="true" />
              <span>{saving ? 'Saving...' : 'Save Profile'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
