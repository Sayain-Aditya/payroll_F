export async function exportAttendanceSummary(rows, month) {
  const mod = await import('xlsx');
  const XLSX = mod.default || mod;
  const data = rows.map((r) => ({
    'Sr.': r.srNo, Name: r.name, Dept: r.dept, Designation: r.designation, Company: r.company || '',
    'Working Days': r.day, Present: r.present, Absent: r.absent,
    Leave: r.leave, CL: r.cl, EW: r.ew, 'Total Attendance': r.totalAttendance,
  }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data), 'Attendance');
  XLSX.writeFile(wb, `attendance-summary-${month}.xlsx`);
}

export async function exportDeptSummary(rows, month) {
  const mod = await import('xlsx');
  const XLSX = mod.default || mod;
  const map = {};
  for (const r of rows) {
    const d = r.dept || 'Unknown';
    if (!map[d]) map[d] = { Dept: d, Employees: 0, 'Total CTC': 0, 'Total Deduction': 0, 'Total Net Salary': 0 };
    map[d].Employees += 1;
    map[d]['Total CTC'] += Number(r.ctc) || 0;
    map[d]['Total Deduction'] += (Number(r.ctc) || 0) - (Number(r.netSalary) || 0);
    map[d]['Total Net Salary'] += Number(r.netSalary) || 0;
  }
  const data = Object.values(map);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data), 'Dept Summary');
  XLSX.writeFile(wb, `dept-salary-summary-${month}.xlsx`);
}

export async function exportSheet(rows, month) {
  const mod = await import('xlsx');
  const XLSX = mod.default || mod;
  const data = rows.map((r) => ({
    'Sr.': r.srNo, Name: r.name, Company: r.company || '', Designation: r.designation, 'Dept.': r.dept, Place: r.place,
    'CTC/Month': r.ctc, Day: r.day, Present: r.present, Leave: r.leave, EW: r.ew, CL: r.cl,
    Absent: r.absent, 'Total Working': r.totalWorking, 'Day Deduction': r.dayDeduction,
    'Total Attendance': r.totalAttendance, 'Net Salary': r.netSalary,
    'Bank Name': r.bankName || '', 'Bank Account No.': r.accountNo || '', 'IFSC': r.ifsc || '',
    'Remark': r.remark || '',
  }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data), month);
  XLSX.writeFile(wb, `payroll-${month}.xlsx`);
}
