import { logoutAction } from '@/app/admin/actions';
import { Icon } from './icons';

/** POST form (Server Function) so logout cannot be triggered by a cross-site link. */
export function LogoutButton({ variant = 'secondary' }: { variant?: 'secondary' | 'ghost' }) {
  return (
    <form action={logoutAction}>
      <button type="submit" className={`adm-btn adm-btn--${variant} adm-btn--sm`}>
        <Icon name="logout" size={16} />
        <span>Log out</span>
      </button>
    </form>
  );
}
