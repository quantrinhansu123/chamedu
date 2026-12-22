/**
 * Parent Manager Page (Refactored)
 * - Children được query từ students collection
 */

import React, { useMemo, useState } from 'react';
import { Search, Plus, Phone, Edit, Trash2, X, Users, UserPlus } from 'lucide-react';
import { useParents } from '../src/hooks/useParents';
import { useStudents } from '../src/hooks/useStudents';
import { ParentWithChildren } from '../src/services/parentService';
import { Parent, Student, StudentStatus } from '../types';
import { ModalPortal } from '@/components/modal-portal';

export interface NewStudentDraft {
  fullName: string;
  dob: string;
  phone: string;
  gender: 'Nam' | 'Nữ';
  status: StudentStatus;
}

interface ParentFormPayload extends Omit<Parent, 'id'> {
  selectedStudentIds: string[];
  newStudents: NewStudentDraft[];
}

export const ParentManager: React.FC = () => {
  const [searchTerm, setSearchTerm] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editingParent, setEditingParent] = useState<ParentWithChildren | null>(null);
  
  const { parents, loading, error, createParent, updateParent, deleteParent, refresh } = useParents(searchTerm);
  const {
    students,
    createStudent,
    updateStudent: updateStudentRecord,
    refresh: refreshStudents,
  } = useStudents();

  const linkAndCreateStudents = async (
    parentId: string,
    parentData: Omit<Parent, 'id'>,
    payload: ParentFormPayload,
    previousChildIds: string[] = []
  ) => {
    const parentName = parentData.name.trim();
    const parentPhone = parentData.phone.trim();

    // Gắn các học sinh được chọn vào phụ huynh
    for (const studentId of payload.selectedStudentIds) {
      await updateStudentRecord(studentId, {
        parentId,
        parentName,
        parentPhone,
      });
    }

    // Bỏ liên kết với học sinh đã bỏ chọn
    const removedIds = previousChildIds.filter((id) => !payload.selectedStudentIds.includes(id));
    for (const studentId of removedIds) {
      await updateStudentRecord(studentId, {
        parentId: '',
        parentName: '',
        parentPhone: '',
      });
    }

    // Tạo học sinh mới ngay từ form phụ huynh
    for (let i = 0; i < payload.newStudents.length; i++) {
      const ns = payload.newStudents[i];
      await createStudent({
        code: `HV${Date.now()}${i}`,
        fullName: ns.fullName.trim(),
        dob: ns.dob || '',
        gender: ns.gender,
        phone: ns.phone.trim(),
        parentId,
        parentName,
        parentPhone,
        status: ns.status,
        careHistory: [],
      } as Omit<Student, 'id'>);
    }

    if (payload.selectedStudentIds.length || removedIds.length || payload.newStudents.length) {
      await refreshStudents();
    }
  };

  const handleCreate = async (payload: ParentFormPayload) => {
    try {
      const parentData: Omit<Parent, 'id'> = {
        name: payload.name.trim(),
        phone: payload.phone.trim(),
        address: payload.address?.trim() || '',
        relationship: payload.relationship,
      };
      const id = await createParent(parentData);
      await linkAndCreateStudents(id, parentData, payload);
      await refresh();
      setShowCreateModal(false);
    } catch (err: any) {
      console.error('Create parent error:', err);
      alert(err?.message || 'Không thể tạo phụ huynh');
    }
  };

  const handleUpdate = async (id: string, payload: ParentFormPayload) => {
    try {
      const parentData: Omit<Parent, 'id'> = {
        name: payload.name.trim(),
        phone: payload.phone.trim(),
        address: payload.address?.trim() || '',
        relationship: payload.relationship,
      };
      const previousChildIds = editingParent?.children.map((child) => child.id) || [];
      await updateParent(id, parentData);
      await linkAndCreateStudents(parentData.phone.trim(), parentData, payload, previousChildIds);
      setShowEditModal(false);
      setEditingParent(null);
      await refresh();
    } catch (err: any) {
      console.error('Update parent error:', err);
      alert(err?.message || 'Không thể cập nhật phụ huynh');
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Bạn có chắc chắn muốn xóa phụ huynh này?')) return;
    try {
      await deleteParent(id);
    } catch (err: any) {
      alert(err.message || 'Không thể xóa phụ huynh');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex justify-between items-center bg-white p-4 rounded-xl shadow-sm border border-gray-100">
        <div>
          <h2 className="text-lg font-bold text-gray-800 flex items-center gap-2">
            <Users className="text-indigo-600" size={24} />
            Danh sách phụ huynh
          </h2>
          <p className="text-sm text-gray-500">Chọn học sinh có sẵn hoặc thêm học sinh mới ngay khi tạo phụ huynh</p>
        </div>
      </div>

      {/* Toolbar */}
      <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-100 flex flex-col md:flex-row gap-4">
        <div className="flex-1">
          <input 
            type="text" 
            placeholder="Tìm kiếm theo tên hoặc SĐT phụ huynh..." 
            className="w-full pl-3 pr-4 py-2 border border-gray-300 rounded hover:border-indigo-400 focus:outline-none focus:ring-1 focus:ring-indigo-500 text-sm"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
        <button 
          onClick={() => setShowCreateModal(true)}
          className="flex items-center gap-2 bg-green-600 text-white px-4 py-2 rounded hover:bg-green-700 text-sm font-medium"
        >
          <Plus size={16} /> Thêm phụ huynh
        </button>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        <table className="w-full text-left text-sm text-gray-600 border-collapse">
          <thead className="bg-white text-gray-800 font-bold border-b-2 border-gray-200">
            <tr>
              <th className="px-4 py-3 border-r border-gray-200 w-16 text-center">No</th>
              <th className="px-4 py-3 border-r border-gray-200 w-1/4">Tên Phụ Huynh</th>
              <th className="px-4 py-3 border-r border-gray-200 w-1/4">Học Sinh</th>
              <th className="px-4 py-3 border-r border-gray-200">Trạng thái</th>
              <th className="px-4 py-3 border-r border-gray-200">Lớp học</th>
              <th className="px-4 py-3">Hành Động</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {loading ? (
              <tr>
                <td colSpan={6} className="text-center py-8 text-gray-500">
                  <div className="flex items-center justify-center gap-2">
                    <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-indigo-600"></div>
                    Đang tải...
                  </div>
                </td>
              </tr>
            ) : error ? (
              <tr>
                <td colSpan={6} className="text-center py-8 text-red-500">
                  Lỗi: {error}
                </td>
              </tr>
            ) : parents.length > 0 ? parents.map((parent, index) => (
              <tr key={parent.id} className="hover:bg-gray-50">
                <td className="px-4 py-3 border-r border-gray-200 text-center align-top pt-4">{index + 1}</td>
                <td className="px-4 py-3 border-r border-gray-200 align-top pt-4">
                  <div className="font-bold text-gray-900">{parent.name}</div>
                  <div className="flex items-center gap-1 text-gray-600 mt-1">
                    <Phone size={12} />
                    <span className="text-xs">{parent.phone}</span>
                  </div>
                </td>
                
                {/* Children Column - Query từ students */}
                <td className="px-0 py-0 border-r border-gray-200 align-top">
                  {parent.children.length > 0 ? parent.children.map((child, cIndex) => (
                    <div 
                      key={child.id} 
                      className={`px-4 py-3 flex flex-col justify-center min-h-[4rem] ${
                        cIndex !== parent.children.length - 1 ? 'border-b border-gray-200' : ''
                      }`}
                    >
                      <div className="font-medium text-gray-900">{child.fullName}</div>
                      <div className="text-xs text-gray-500">{child.code}</div>
                    </div>
                  )) : (
                    <div className="px-4 py-3 text-gray-400 italic min-h-[4rem] flex items-center">
                      Chưa có học sinh
                    </div>
                  )}
                </td>

                {/* Status Column */}
                <td className="px-0 py-0 border-r border-gray-200 align-top">
                  {parent.children.length > 0 ? parent.children.map((child, cIndex) => (
                    <div 
                      key={child.id} 
                      className={`px-4 py-3 flex items-center min-h-[4rem] ${
                        cIndex !== parent.children.length - 1 ? 'border-b border-gray-200' : ''
                      }`}
                    >
                      <span className={`inline-block shrink-0 whitespace-nowrap px-2 py-0.5 rounded text-xs font-medium ${
                        child.status === StudentStatus.ACTIVE ? 'bg-green-100 text-green-700' : 
                        child.status === StudentStatus.RESERVED ? 'bg-orange-100 text-orange-700' : 
                        child.status === StudentStatus.TRIAL ? 'bg-blue-100 text-blue-700' :
                        'bg-gray-100 text-gray-600'
                      }`}>
                        {child.status}
                      </span>
                    </div>
                  )) : <div className="px-4 py-3 min-h-[4rem]">-</div>}
                </td>

                {/* Class Column */}
                <td className="px-0 py-0 border-r border-gray-200 align-top">
                  {parent.children.length > 0 ? parent.children.map((child, cIndex) => (
                    <div 
                      key={child.id} 
                      className={`px-4 py-3 flex items-center min-h-[4rem] ${
                        cIndex !== parent.children.length - 1 ? 'border-b border-gray-200' : ''
                      }`}
                    >
                      <span className="text-gray-900">{child.class || '-'}</span>
                    </div>
                  )) : <div className="px-4 py-3 min-h-[4rem]">-</div>}
                </td>

                {/* Action Column */}
                <td className="px-4 py-3 align-top pt-4">
                  <div className="flex items-center gap-2">
                    <button 
                      onClick={() => { setEditingParent(parent); setShowEditModal(true); }}
                      className="text-gray-400 hover:text-indigo-600 p-1"
                      title="Chỉnh sửa"
                    >
                      <Edit size={16} />
                    </button>
                    <button 
                      onClick={() => handleDelete(parent.id)}
                      className="text-gray-400 hover:text-red-600 p-1"
                      title="Xóa"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </td>
              </tr>
            )) : (
              <tr>
                <td colSpan={6} className="text-center py-8 text-gray-500">
                  <Users size={48} className="mx-auto mb-2 opacity-20" />
                  Không tìm thấy phụ huynh nào.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Create Parent Modal */}
      {showCreateModal && (
        <ParentModal
          students={students}
          onClose={() => setShowCreateModal(false)}
          onSubmit={handleCreate}
        />
      )}

      {/* Edit Parent Modal */}
      {showEditModal && editingParent && (
        <ParentModal
          parent={editingParent}
          students={students}
          onClose={() => { setShowEditModal(false); setEditingParent(null); }}
          onSubmit={(data) => handleUpdate(editingParent.id, data)}
        />
      )}
    </div>
  );
};

// ============================================
// PARENT MODAL (Create/Edit)
// ============================================
interface ParentModalProps {
  parent?: ParentWithChildren;
  students: Student[];
  onClose: () => void;
  onSubmit: (data: ParentFormPayload) => Promise<void> | void;
}

const emptyNewStudent: NewStudentDraft = {
  fullName: '',
  dob: '',
  phone: '',
  gender: 'Nam',
  status: StudentStatus.ACTIVE,
};

const ParentModal: React.FC<ParentModalProps> = ({ parent, students, onClose, onSubmit }) => {
  const [formData, setFormData] = useState({
    name: parent?.name || '',
    phone: parent?.phone || '',
    address: parent?.address || '',
    relationship: (parent?.relationship || 'Bố') as Parent['relationship'],
  });
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>(
    () => parent?.children.map((child) => child.id) || []
  );
  const [studentSearch, setStudentSearch] = useState('');
  const [newStudents, setNewStudents] = useState<NewStudentDraft[]>([]);
  const [newStudent, setNewStudent] = useState<NewStudentDraft>(emptyNewStudent);
  const [showNewStudentForm, setShowNewStudentForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const selectedStudents = useMemo(
    () =>
      selectedStudentIds
        .map((id) => students.find((s) => s.id === id) || parent?.children.find((c) => c.id === id))
        .filter((s): s is Student => Boolean(s)),
    [selectedStudentIds, students, parent]
  );

  const filteredStudents = useMemo(() => {
    const term = studentSearch.trim().toLowerCase();
    if (!term) return students;
    return students.filter(
      (s) =>
        s.fullName.toLowerCase().includes(term) ||
        (s.code || '').toLowerCase().includes(term) ||
        (s.phone || '').includes(term)
    );
  }, [students, studentSearch]);

  const toggleStudent = (studentId: string) => {
    setSelectedStudentIds((prev) =>
      prev.includes(studentId) ? prev.filter((id) => id !== studentId) : [...prev, studentId]
    );
  };

  const handleAddNewStudent = () => {
    const fullName = newStudent.fullName.trim();
    if (!fullName) {
      alert('Vui lòng nhập họ tên học sinh');
      return;
    }
    const phone = newStudent.phone.trim();
    if (phone && newStudents.some((s) => s.phone === phone)) {
      alert('Số điện thoại học sinh đã có trong danh sách thêm mới');
      return;
    }
    setNewStudents((prev) => [
      ...prev,
      { ...newStudent, fullName, phone, dob: newStudent.dob || '' },
    ]);
    setNewStudent(emptyNewStudent);
    setShowNewStudentForm(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      await onSubmit({
        name: formData.name.trim(),
        phone: formData.phone.trim(),
        address: formData.address.trim(),
        relationship: formData.relationship,
        selectedStudentIds,
        newStudents,
      });
    } catch (err: any) {
      console.error('Submit parent error:', err);
      alert(err?.message || 'Có lỗi xảy ra, vui lòng thử lại');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalPortal>
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full max-h-[90vh] flex flex-col">
        <div className="border-b border-gray-200 px-6 py-4 flex items-center justify-between">
          <h3 className="text-xl font-bold text-gray-800">
            {parent ? 'Chỉnh sửa phụ huynh' : 'Thêm phụ huynh mới'}
          </h3>
          <button type="button" onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <X size={24} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Họ tên phụ huynh <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
              placeholder="Nguyễn Văn A"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Số điện thoại <span className="text-red-500">*</span>
              </label>
              <input
                type="tel"
                required
                value={formData.phone}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                placeholder="0123456789"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Quan hệ
              </label>
              <select
                value={formData.relationship}
                onChange={(e) => setFormData({ ...formData, relationship: e.target.value as Parent['relationship'] })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
              >
                <option value="Bố">Bố</option>
                <option value="Mẹ">Mẹ</option>
                <option value="Ông/Bà">Ông/Bà</option>
                <option value="Khác">Khác</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Địa chỉ
            </label>
            <input
              type="text"
              value={formData.address}
              onChange={(e) => setFormData({ ...formData, address: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
              placeholder="Số nhà, đường, quận..."
            />
          </div>

          {/* Học sinh của phụ huynh */}
          <div className="border-t border-gray-200 pt-4 space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-sm font-semibold text-gray-800 flex items-center gap-1.5">
                <Users size={16} className="text-indigo-600" />
                Học sinh của phụ huynh
              </label>
              <button
                type="button"
                onClick={() => setShowNewStudentForm((prev) => !prev)}
                className="inline-flex items-center gap-1 text-sm font-medium text-indigo-600 hover:text-indigo-700"
              >
                <UserPlus size={15} />
                {showNewStudentForm ? 'Đóng' : 'Thêm học sinh mới'}
              </button>
            </div>

            {selectedStudents.length > 0 || newStudents.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {selectedStudents.map((student) => (
                  <span
                    key={student.id}
                    className="inline-flex items-center gap-1 rounded-full bg-indigo-50 text-indigo-700 px-2.5 py-1 text-xs font-medium"
                  >
                    {student.fullName}
                    {student.code ? <span className="text-indigo-400">· {student.code}</span> : null}
                    <button
                      type="button"
                      onClick={() => toggleStudent(student.id)}
                      className="ml-1 text-indigo-400 hover:text-red-500"
                      title="Bỏ chọn"
                    >
                      <X size={12} />
                    </button>
                  </span>
                ))}
                {newStudents.map((student, index) => (
                  <span
                    key={`new-${index}`}
                    className="inline-flex items-center gap-1 rounded-full bg-green-50 text-green-700 px-2.5 py-1 text-xs font-medium"
                  >
                    <Plus size={12} />
                    {student.fullName}
                    <span className="text-green-500">· Mới</span>
                    <button
                      type="button"
                      onClick={() => setNewStudents((prev) => prev.filter((_, i) => i !== index))}
                      className="ml-1 text-green-500 hover:text-red-500"
                      title="Xóa học sinh mới"
                    >
                      <X size={12} />
                    </button>
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-xs text-gray-500">
                Chưa chọn học sinh nào. Chọn học sinh có sẵn bên dưới hoặc thêm học sinh mới.
              </p>
            )}

            {showNewStudentForm && (
              <div className="rounded-lg border border-indigo-200 bg-indigo-50/40 p-3 space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div className="col-span-2">
                    <label className="block text-xs font-medium text-gray-700 mb-1">
                      Họ tên học sinh <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={newStudent.fullName}
                      onChange={(e) => setNewStudent({ ...newStudent, fullName: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent bg-white"
                      placeholder="Nguyễn Văn B"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">Ngày sinh</label>
                    <input
                      type="date"
                      value={newStudent.dob}
                      onChange={(e) => setNewStudent({ ...newStudent, dob: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">Số điện thoại</label>
                    <input
                      type="tel"
                      value={newStudent.phone}
                      onChange={(e) => setNewStudent({ ...newStudent, phone: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent bg-white"
                      placeholder="0123456789"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">Giới tính</label>
                    <select
                      value={newStudent.gender}
                      onChange={(e) => setNewStudent({ ...newStudent, gender: e.target.value as 'Nam' | 'Nữ' })}
                      className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent bg-white"
                    >
                      <option value="Nam">Nam</option>
                      <option value="Nữ">Nữ</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">Trạng thái</label>
                    <select
                      value={newStudent.status}
                      onChange={(e) => setNewStudent({ ...newStudent, status: e.target.value as StudentStatus })}
                      className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent bg-white"
                    >
                      {Object.values(StudentStatus).map((status) => (
                        <option key={status} value={status}>{status}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleAddNewStudent}
                    className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-700"
                  >
                    <Plus size={14} /> Thêm vào danh sách
                  </button>
                </div>
              </div>
            )}

            <div>
              <div className="relative">
                <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  value={studentSearch}
                  onChange={(e) => setStudentSearch(e.target.value)}
                  placeholder="Tìm học sinh có sẵn theo tên, mã hoặc SĐT..."
                  className="w-full pl-9 pr-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                />
              </div>
              <div className="mt-2 max-h-44 overflow-y-auto rounded-lg border border-gray-200 divide-y divide-gray-100">
                {filteredStudents.length > 0 ? filteredStudents.slice(0, 100).map((student) => {
                  const checked = selectedStudentIds.includes(student.id);
                  const linkedToOther =
                    !checked &&
                    Boolean(student.parentPhone?.trim()) &&
                    student.parentPhone!.trim() !== formData.phone.trim();
                  return (
                    <button
                      key={student.id}
                      type="button"
                      onClick={() => toggleStudent(student.id)}
                      className={`w-full flex items-center gap-2 px-3 py-2 text-left text-sm transition-colors ${
                        checked ? 'bg-indigo-50' : 'hover:bg-gray-50'
                      }`}
                    >
                      <span
                        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                          checked ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-gray-300 bg-white'
                        }`}
                      >
                        {checked && (
                          <svg viewBox="0 0 12 12" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2">
                            <path d="M2 6l3 3 5-5" strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium text-gray-800">{student.fullName}</span>
                        <span className="block truncate text-xs text-gray-500">
                          {student.code || 'Chưa có mã'}
                          {student.status ? ` · ${student.status}` : ''}
                          {linkedToOther && student.parentPhone
                            ? ` · Đang gắn PH: ${student.parentName || student.parentPhone}`
                            : ''}
                        </span>
                      </span>
                    </button>
                  );
                }) : (
                  <div className="px-3 py-4 text-center text-sm text-gray-400">
                    Không tìm thấy học sinh nào. Bạn có thể thêm học sinh mới ở trên.
                  </div>
                )}
              </div>
              {filteredStudents.length > 100 && (
                <p className="mt-1 text-xs text-gray-400">
                  Hiển thị 100/{filteredStudents.length} học sinh. Nhập từ khóa để tìm nhanh hơn.
                </p>
              )}
            </div>
          </div>

          <div className="flex gap-3 justify-end pt-4 border-t border-gray-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {submitting ? 'Đang lưu...' : parent ? 'Lưu thay đổi' : 'Thêm phụ huynh'}
            </button>
          </div>
        </form>
      </div>
    </div>
    </ModalPortal>
  );
};
