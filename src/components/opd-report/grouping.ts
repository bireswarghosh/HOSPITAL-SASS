import { getRecordPaymentMethods, resolvePaymentModeName, type ReportRow } from './types'

export type GroupBuckets = Record<string, ReportRow[]>

export function chargeName(item: { ChargeName?: string | null; OtherCharge?: string | null }) {
  return (item.ChargeName || item.OtherCharge || '').trim()
}

export function performGrouping(list: ReportRow[], key: string): GroupBuckets {
  let groups: GroupBuckets = {}

  if (key === 'payment') {
    const hasMode = (r: ReportRow, modes: string[]) => {
      const m = getRecordPaymentMethods(r as unknown as Record<string, unknown>)
      if (m && m.length > 0) return m.some((x) => modes.includes(resolvePaymentModeName(x.type, x)))
      return modes.includes(resolvePaymentModeName(r.PaymentType, r as unknown as Record<string, unknown>))
    }
    groups = {
      CASH: list.filter((r) => hasMode(r, ['Cash'])),
      'UPI / ONLINE': list.filter((r) => hasMode(r, ['UPI / Online'])),
      'BANK / CARD / CHEQUE': list.filter((r) => hasMode(r, ['Bank / Card / Cheque'])),
    }
  } else if (key === 'doctor') {
    const uniqueDocs = [...new Set(list.map((r) => r.DoctorName).filter(Boolean))].sort()
    uniqueDocs.forEach((docName) => {
      groups[String(docName).toUpperCase()] = list.filter((r) => r.DoctorName === docName)
    })
    if (list.some((r) => !r.DoctorName)) {
      groups['NO DOCTOR ASSIGNED'] = list.filter((r) => !r.DoctorName)
    }
  } else if (key === 'user') {
    const uniqueUsers = [...new Set(list.map((r) => r.UserName).filter(Boolean))].sort()
    uniqueUsers.forEach((userName) => {
      groups[`USER: ${String(userName).toUpperCase()}`] = list.filter(
        (r) => r.UserName === userName
      )
    })
    if (list.some((r) => !r.UserName)) {
      groups['NO USER ASSIGNED'] = list.filter((r) => !r.UserName)
    }
  } else if (key === 'date') {
    const dateOf = (r: ReportRow) =>
      r.OutBillDate
        ? String(r.OutBillDate).split('T')[0]
        : r.PVisitDate
          ? String(r.PVisitDate).split('T')[0]
          : r.RegDate
            ? String(r.RegDate).split('T')[0]
            : 'NO DATE'
    const uniqueDates = [...new Set(list.map(dateOf))].sort()
    uniqueDates.forEach((dVal) => {
      groups[dVal] = list.filter((r) => dateOf(r) === dVal)
    })
  } else if (key === 'patient') {
    const uniquePatients = [...new Set(list.map((r) => r.PatientName).filter(Boolean))].sort()
    uniquePatients.forEach((pName) => {
      groups[String(pName).toUpperCase()] = list.filter((r) => r.PatientName === pName)
    })
  } else if (key === 'sex') {
    groups = {
      MALE: list.filter((r) => r.Sex === 'M' || String(r.Sex).toLowerCase() === 'male'),
      FEMALE: list.filter((r) => r.Sex === 'F' || String(r.Sex).toLowerCase() === 'female'),
      OTHERS: list.filter((r) => !['M', 'F', 'male', 'female'].includes(String(r.Sex))),
    }
  } else if (key === 'address') {
    const uniqueAddrs = [...new Set(list.map((r) => r.Add1).filter(Boolean))].sort()
    uniqueAddrs.forEach((addr) => {
      groups[String(addr).toUpperCase()] = list.filter((r) => r.Add1 === addr)
    })
    if (list.some((r) => !r.Add1)) {
      groups['NO ADDRESS PROVIDED'] = list.filter((r) => !r.Add1)
    }
  } else if (key === 'charge') {
    const uniqueCharges = new Set<string>()
    list.forEach((r) => {
      ;(r.items || []).forEach((item) => {
        const name = chargeName(item)
        if (name) uniqueCharges.add(name.toUpperCase())
      })
    })
    ;[...uniqueCharges].sort().forEach((cName) => {
      groups[cName] = list.filter((r) =>
        (r.items || []).some((item) => chargeName(item).toUpperCase() === cName)
      )
    })
  }

  Object.keys(groups).forEach((g) => {
    if (groups[g].length === 0 && key !== 'payment' && key !== 'sex') {
      delete groups[g]
    }
  })
  return groups
}
