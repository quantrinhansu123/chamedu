/**
 * Attendance Page (simplified)
 * Gồm nút "Thêm mới": chọn Ngày + Lớp → chỉ hiện học sinh của lớp đó → tick chọn & trạng thái → lưu điểm danh.
 */

import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, Plus, Search, Users, X, CheckCircle, AlertCircle } from 'lucide-react';
import { ModalPortal } from '@/components/modal-portal';
import { useClasses } from '../src/hooks/useClasses';
import { useStudents } from '../src/hooks/useStudents';
import { useAuth } from '../src/hooks/useAuth';
import {
  checkExistingAttendance,
  getStudentAttendanceByClassAndDate,
  saveFullAttendance,
} from '../src/services/attendanceService';
import { getSessionByClassAndDate } from '../src/services/sessionService';
import { AttendanceStatus, ClassModel, Student } from '../types';

const getTodayISO = (): string => {
  const d = new Date();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${month}-${day}`;
};

const formatDateVN = (isoDate: string): string => {
  if (!isoDate) return '';
  const [y, m, d] = isoDate.split('-');
  if (!y || !m || !d) return isoDate;
  return `${d}/${m}/${y}`;
};

const isStudentInClass = (student: Student, cls: ClassModel): boolean =>
  student.classId === cls.id ||
  (student.classIds || []).includes(cls.id) ||
  student.class === cls.name;

const STATUS_OPTIONS: { value: AttendanceStatus; label: string }[] = [
  { value: AttendanceStatus.ON_TIME, label: 'Đúng giờ' },
  { value: AttendanceStatus.LATE, label: 'Trễ giờ' },
  { value: AttendanceStatus.ABSENT, label: 'Vắng' },
  { value: AttendanceStatus.RESERVED, label: 'Nghỉ có phép' },
];

export const Attendance: React.FC = () => {
  const { classes, loading: classesLoading } = useClasses();
  const { students, loading: studentsLoading } = useStudents();
  const { staffData } = useAuth();

  const [showModal, setShowModal] = useState(false);
  const [date, setDate] = useState<string>(getTodayISO());
  const [classId, setClassId] = useState<string>('');
  const [search, setSearch] = useState<string>('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [statuses, setStatuses] = useState<Record<string, AttendanceStatus>>({});
  const [loadingExisting, setLoadingExisting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const selectedClass = useMemo(
    () => classes.find((c) => c.id === classId) || null,
    [classes, classId]
  );

  const classStudents = useMemo(() => {
    if (!selectedClass) return [];
    const term = search.trim().toLowerCase();
    return students.filter((s) => {
      if (!isStudentInClass(s, selectedClass)) return false;
      if (!term) return true;
      return (
        (s.fullName || '').toLowerCase().includes(term) ||
        (s.code || '').toLowerCase().includes(term) ||
        (s.phone || '').toLowerCase().includes(term)
      );
    });
  }, [students, selectedClass, search]);

  // Load điểm danh đã có (nếu có) khi chọn Ngày + Lớp
  useEffect(() => {
    if (!showModal || !selectedClass || !date) return;
    let cancelled = false;

    const loadExisting = async () => {
      setLoadingExisting(true);
      try {
        const records = await getStudentAttendanceByClassAndDate(selectedClass.id, date);
        if (cancelled) return;
        const ids: string[] = [];
        const nextStatuses: Record<string, AttendanceStatus> = {};
        records.forEach((r) => {
          const status = r.status && r.status !== AttendanceStatus.PENDING ? r.status : AttendanceStatus.ON_TIME;
          ids.push(r.studentId);
          nextStatuses[r.studentId] = status;
        });
        setSelectedIds(ids);
        setStatuses(nextStatuses);
      } catch (err) {
        console.error('Error loading existing attendance:', err);
        if (!cancelled) {
          setSelectedIds([]);
          setStatuses({});
        }
      } finally {
        if (!cancelled) setLoadingExisting(false);
      }
    };

    loadExisting();
    return () => {
      cancelled = true;
    };
  }, [showModal, selectedClass, date]);

  const openModal = () => {
    setDate(getTodayISO());
    setClassId('');
    setSearch('');
    setSelectedIds([]);
    setStatuses({});
    setMessage(null);
    setShowModal(true);
  };

  const closeModal = () => {
    if (saving) return;
    setShowModal(false);
  };

  const toggleStudent = (student: Student) => {
    setSelectedIds((prev) => {
      if (prev.includes(student.id)) {
        return prev.filter((x) => x !== student.id);
      }
      setStatuses((prevStatuses) => ({
        ...prevStatuses,
        [student.id]: prevStatuses[student.id] || AttendanceStatus.ON_TIME,
      }));
      return [...prev, student.id];
    });
  };

  const setStudentStatus = (studentId: string, status: AttendanceStatus) => {
    setStatuses((prev) => ({ ...prev, [studentId]: status }));
  };

  const allSelected =
    classStudents.length > 0 && classStudents.every((s) => selectedIds.includes(s.id));

  const toggleAll = () => {
    if (allSelected) {
      const classSet = new Set(classStudents.map((s) => s.id));
      setSelectedIds((prev) => prev.filter((id) => !classSet.has(id)));
    } else {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        classStudents.forEach((s) => next.add(s.id));
        return Array.from(next);
      });
      setStatuses((prev) => {
        const next = { ...prev };
        classStudents.forEach((s) => {
          if (!next[s.id]) next[s.id] = AttendanceStatus.ON_TIME;
        });
        return next;
      });
    }
  };

  const handleSave = async () => {
    if (!selectedClass) {
      alert('Vui lòng chọn lớp.');
      return;
    }
    if (!date) {
      alert('Vui lòng chọn ngày.');
      return;
    }
    if (selectedIds.length === 0) {
      alert('Vui lòng chọn ít nhất một học sinh.');
      return;
    }

    setSaving(true);
    try {
      const chosen = students.filter((s) => selectedIds.includes(s.id) && isStudentInClass(s, selectedClass));
      const studentRows = chosen.map((s) => ({
        studentId: s.id,
        studentName: s.fullName,
        studentCode: s.code || '',
        status: statuses[s.id] || AttendanceStatus.ON_TIME,
      }));

      const [existing, session] = await Promise.all([
        checkExistingAttendance(selectedClass.id, date),
        getSessionByClassAndDate(selectedClass.id, date).catch(() => null),
      ]);

      const countBy = (fn: (status: AttendanceStatus) => boolean) =>
        studentRows.filter((s) => fn(s.status)).length;
      const present = countBy(
        (st) => st === AttendanceStatus.ON_TIME || st === AttendanceStatus.LATE
      );
      const absent = countBy((st) => st === AttendanceStatus.ABSENT);
      const reserved = countBy((st) => st === AttendanceStatus.RESERVED);

      await saveFullAttendance(
        {
          classId: selectedClass.id,
          className: selectedClass.name,
          date,
          sessionNumber: session?.sessionNumber ?? existing?.sessionNumber ?? null,
          sessionId: session?.id ?? existing?.sessionId ?? null,
          totalStudents: studentRows.length,
          present,
          absent,
          reserved,
          tutored: 0,
          unitPrice: existing?.unitPrice ?? 0,
          billableStudents: present,
          sessionAmount: (existing?.unitPrice ?? 0) * present,
          status: 'Đã điểm danh',
          attendanceType: session?.id ? 'session' : 'manual',
          createdBy: staffData?.name || 'Hệ thống',
        },
        studentRows
      );

      setShowModal(false);
      setMessage({
        type: 'success',
        text: `Đã lưu điểm danh lớp ${selectedClass.name} ngày ${formatDateVN(date)} (${studentRows.length} học sinh).`,
      });
    } catch (err: any) {
      console.error('Error saving attendance:', err);
      alert('Không thể lưu điểm danh: ' + (err?.message || 'Lỗi không xác định'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4 flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-gray-800">Điểm danh</h2>
          <p className="text-sm text-gray-500">Chọn ngày và lớp để điểm danh học sinh</p>
        </div>
        <button
          onClick={openModal}
          className="flex items-center gap-2 bg-green-600 text-white px-4 py-2 rounded-lg hover:bg-green-700 transition-colors text-sm font-medium"
        >
          <Plus size={16} /> Thêm mới
        </button>
      </div>

      {/* Message */}
      {message && (
        <div
          className={`flex items-center gap-2 px-4 py-3 rounded-lg text-sm ${
            message.type === 'success'
              ? 'bg-green-50 text-green-700 border border-green-200'
              : 'bg-red-50 text-red-700 border border-red-200'
          }`}
        >
          {message.type === 'success' ? <CheckCircle size={18} /> : <AlertCircle size={18} />}
          <span>{message.text}</span>
          <button
            onClick={() => setMessage(null)}
            className="ml-auto opacity-60 hover:opacity-100"
            title="Đóng"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* Modal: Ngày + Lớp → học sinh của lớp */}
      {showModal && (
        <ModalPortal>
          <div
            className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
            onClick={closeModal}
          >
            <div
              className="bg-white rounded-xl shadow-2xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal header */}
              <div className="border-b border-gray-200 px-6 py-4 flex items-center justify-between">
                <h3 className="text-lg font-bold text-gray-800">Thêm mới điểm danh</h3>
                <button
                  onClick={closeModal}
                  className="text-gray-400 hover:text-gray-600"
                  disabled={saving}
                >
                  <X size={22} />
                </button>
              </div>

              {/* Modal body */}
              <div className="p-6 overflow-y-auto flex-1 space-y-4">
                {/* Ngày + Lớp */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      <Calendar size={14} className="inline mr-1 -mt-0.5" />
                      Ngày
                    </label>
                    <input
                      type="date"
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      <Users size={14} className="inline mr-1 -mt-0.5" />
                      Lớp
                    </label>
                    <select
                      value={classId}
                      onChange={(e) => {
                        setClassId(e.target.value);
                        setSelectedIds([]);
                        setStatuses({});
                        setSearch('');
                      }}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-green-500"
                      disabled={classesLoading}
                    >
                      <option value="">-- Chọn lớp --</option>
                      {classes.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Thông tin đã chọn */}
                {selectedClass && (
                  <div className="bg-gray-50 border border-gray-200 rounded-lg px-4 py-2 text-sm text-gray-600 flex flex-wrap gap-x-6 gap-y-1">
                    <span>
                      <span className="text-gray-500">Ngày:</span>{' '}
                      <span className="font-medium text-gray-800">{formatDateVN(date)}</span>
                    </span>
                    <span>
                      <span className="text-gray-500">Lớp:</span>{' '}
                      <span className="font-medium text-gray-800">{selectedClass.name}</span>
                    </span>
                  </div>
                )}

                {/* Danh sách học sinh của lớp */}
                {!selectedClass ? (
                  <div className="text-center py-8 text-gray-400 text-sm">
                    Chọn lớp để xem học sinh của lớp
                  </div>
                ) : (
                  <>
                    <div className="flex items-center justify-between gap-3">
                      <div className="relative flex-1">
                        <Search
                          className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                          size={16}
                        />
                        <input
                          type="text"
                          value={search}
                          onChange={(e) => setSearch(e.target.value)}
                          placeholder="Tìm theo tên, mã học viên, số điện thoại..."
                          className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={toggleAll}
                        disabled={classStudents.length === 0}
                        className="px-3 py-2 text-xs border border-gray-300 rounded-lg text-gray-600 hover:bg-gray-50 disabled:opacity-50 whitespace-nowrap"
                      >
                        {allSelected ? 'Bỏ chọn tất cả' : 'Chọn tất cả'}
                      </button>
                    </div>

                    <div className="border border-gray-200 rounded-lg overflow-hidden">
                      <div className="max-h-72 overflow-y-auto divide-y divide-gray-100">
                        {studentsLoading || loadingExisting ? (
                          <div className="px-4 py-8 text-center text-sm text-gray-400">
                            Đang tải danh sách học sinh...
                          </div>
                        ) : classStudents.length === 0 ? (
                          <div className="px-4 py-8 text-center text-sm text-gray-400">
                            Lớp này chưa có học sinh phù hợp
                          </div>
                        ) : (
                          classStudents.map((s) => {
                            const checked = selectedIds.includes(s.id);
                            const status = statuses[s.id] || AttendanceStatus.ON_TIME;
                            return (
                              <div
                                key={s.id}
                                className={`flex items-center gap-3 px-4 py-2.5 ${
                                  checked ? 'bg-green-50/60' : 'hover:bg-gray-50'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleStudent(s)}
                                  className="rounded border-gray-300 text-green-600 focus:ring-green-500 cursor-pointer"
                                />
                                <div
                                  className="min-w-0 flex-1 cursor-pointer"
                                  onClick={() => toggleStudent(s)}
                                >
                                  <p className="text-sm font-medium text-gray-800 truncate">
                                    {s.fullName}
                                  </p>
                                  <p className="text-xs text-gray-500 truncate">
                                    {s.code || '—'}
                                    {s.phone ? ` · ${s.phone}` : ''}
                                  </p>
                                </div>
                                {checked && (
                                  <select
                                    value={status}
                                    onChange={(e) =>
                                      setStudentStatus(s.id, e.target.value as AttendanceStatus)
                                    }
                                    className="px-2 py-1 border border-gray-300 rounded-lg text-xs bg-white focus:outline-none focus:ring-2 focus:ring-green-500"
                                  >
                                    {STATUS_OPTIONS.map((opt) => (
                                      <option key={opt.value} value={opt.value}>
                                        {opt.label}
                                      </option>
                                    ))}
                                  </select>
                                )}
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>
                  </>
                )}
              </div>

              {/* Modal footer */}
              <div className="border-t border-gray-200 px-6 py-4 flex items-center justify-between gap-3 bg-gray-50">
                <span className="text-sm text-gray-600">
                  Đã chọn <span className="font-semibold text-green-700">{selectedIds.length}</span>{' '}
                  học sinh
                </span>
                <div className="flex items-center gap-3">
                  <button
                    onClick={closeModal}
                    disabled={saving}
                    className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-100 text-sm disabled:opacity-50"
                  >
                    Hủy
                  </button>
                  <button
                    onClick={handleSave}
                    disabled={saving || !selectedClass || selectedIds.length === 0}
                    className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 text-sm font-medium disabled:opacity-50 flex items-center gap-2"
                  >
                    <Plus size={16} />
                    {saving ? 'Đang lưu...' : `Lưu điểm danh (${selectedIds.length})`}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
};
