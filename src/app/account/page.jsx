import { lineReturnPath } from '../../membership/return-path.mjs';
import AccountPage from '../../components/account/account-page.jsx';

export const metadata = { title: 'บัญชีของฉัน | Nugaom AI Pick' };
export default async function Page({ searchParams }) {
  const params = await searchParams;
  return <AccountPage returnTo={lineReturnPath(params?.from)} />;
}
