import { redirect } from 'next/navigation'

export default function SubDepartmentRedirectPage() {
  redirect('/DepartmentGroup?tab=subdept')
}
