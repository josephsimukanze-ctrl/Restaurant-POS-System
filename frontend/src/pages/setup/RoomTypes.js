import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { MdAdd, MdEdit, MdDelete, MdClose, MdHotel } from 'react-icons/md';
import toast from '../../utils/toast';
import useConfirm from '../../hooks/useConfirm';

const API = process.env.REACT_APP_API_URL || '/api';
const EMPTY_TYPE = { name: '', rate_per_night: '', description: '', status: 'Active' };
const EMPTY_ROOM = { number: '', room_type_id: '', floor: '1' };
const inputStyle = { width: '100%', padding: '9px 12px', border: '1.5px solid #e2e8f0', borderRadius: 10, fontSize: 14, outline: 'none', boxSizing: 'border-box' };
const labelStyle = { fontSize: 12, fontWeight: 600, color: '#374151', display: 'block', marginBottom: 4 };

const STATUS_STYLE = { available: { bg: '#dcfce7', color: '#15803d' }, occupied: { bg: '#fee2e2', color: '#dc2626' }, maintenance: { bg: '#f1f5f9', color: '#64748b' } };

export default function RoomTypes() {
  const [types, setTypes]       = useState([]);
  const [rooms, setRooms]       = useState([]);
  const [showTypeModal, setShowTypeModal] = useState(false);
  const [showRoomModal, setShowRoomModal] = useState(false);
  const [editingType, setEditingType] = useState(null);
  const [editingRoom, setEditingRoom] = useState(null);
  const [typeForm, setTypeForm] = useState(EMPTY_TYPE);
  const [roomForm, setRoomForm] = useState(EMPTY_ROOM);
  const [loading, setLoading]   = useState(false);
  const { confirm, ConfirmDialog } = useConfirm();

  const loadTypes = () => axios.get(`${API}/room-types`).then(r => setTypes(r.data)).catch(() => {});
  const loadRooms = () => axios.get(`${API}/rooms`).then(r => setRooms(r.data)).catch(() => {});
  useEffect(() => { loadTypes(); loadRooms(); }, []);

  const tf = k => ({ value: typeForm[k], onChange: e => setTypeForm(p => ({ ...p, [k]: e.target.value })) });
  const rf = k => ({ value: roomForm[k], onChange: e => setRoomForm(p => ({ ...p, [k]: e.target.value })) });

  const openAddType  = () => { setTypeForm(EMPTY_TYPE); setEditingType(null); setShowTypeModal(true); };
  const openEditType = (t) => { setTypeForm({ name: t.name, rate_per_night: t.rate_per_night, description: t.description || '', status: t.status }); setEditingType(t.id); setShowTypeModal(true); };
  const openAddRoom  = () => { setRoomForm(EMPTY_ROOM); setEditingRoom(null); setShowRoomModal(true); };
  const openEditRoom = (r) => { setRoomForm({ number: r.number, room_type_id: r.room_type_id || '', floor: r.floor || '1' }); setEditingRoom(r.id); setShowRoomModal(true); };

  const saveType = async () => {
    if (!typeForm.name.trim() || !typeForm.rate_per_night) { toast.warning('Name and rate per night are required'); return; }
    setLoading(true);
    try {
      if (editingType) await axios.put(`${API}/room-types/${editingType}`, typeForm);
      else             await axios.post(`${API}/room-types`, typeForm);
      setShowTypeModal(false); loadTypes();
    } catch (err) { toast.error(err.response?.data?.error || 'Error'); }
    finally { setLoading(false); }
  };

  const saveRoom = async () => {
    if (!roomForm.number.trim()) { toast.warning('Room number is required'); return; }
    setLoading(true);
    try {
      if (editingRoom) await axios.put(`${API}/rooms/${editingRoom}`, roomForm);
      else             await axios.post(`${API}/rooms`, roomForm);
      setShowRoomModal(false); loadRooms();
    } catch (err) { toast.error(err.response?.data?.error || 'Error'); }
    finally { setLoading(false); }
  };

  const deleteType = async (id, name) => {
    if (!await confirm(`Delete room type "${name}"?`, { confirmText: 'Delete', danger: true })) return;
    try { await axios.delete(`${API}/room-types/${id}`); loadTypes(); }
    catch (err) { toast.error(err.response?.data?.error || 'Error'); }
  };

  const deleteRoom = async (id, num) => {
    if (!await confirm(`Delete Room ${num}?`, { confirmText: 'Delete', danger: true })) return;
    try { await axios.delete(`${API}/rooms/${id}`); loadRooms(); }
    catch (err) { toast.error(err.response?.data?.error || 'Error'); }
  };

  return (
    <div style={{ padding: 32 }}>
      {ConfirmDialog}
      <h2 style={{ margin: '0 0 24px', fontSize: 22, color: '#0d1b4b' }}>Lodge Setup</h2>

      <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap', alignItems: 'flex-start' }}>

        {/* Room Types */}
        <div style={{ background: '#fff', borderRadius: 12, padding: 24, flex: 1, minWidth: 300, boxShadow: '0 1px 4px rgba(0,0,0,0.08)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <h3 style={{ margin: 0, fontSize: 16 }}>Room Types</h3>
            <button onClick={openAddType} style={{ display: 'flex', alignItems: 'center', gap: 5, background: '#0d1b4b', color: '#fff', border: 'none', borderRadius: 7, padding: '8px 14px', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}><MdAdd /> Add Type</button>
          </div>
          {types.length === 0 && <p style={{ color: '#94a3b8', fontSize: 14, textAlign: 'center', padding: '20px 0' }}>No room types yet</p>}
          {types.map(t => (
            <div key={t.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px', background: '#f8fafc', borderRadius: 8, marginBottom: 8 }}>
              <MdHotel style={{ color: '#6366f1', fontSize: 22, flexShrink: 0 }} />
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 600, fontSize: 14, color: '#1e293b' }}>{t.name}</div>
                <div style={{ fontSize: 12, color: '#64748b' }}>${parseFloat(t.rate_per_night || 0).toFixed(2)}/night{t.description ? ` • ${t.description}` : ''}</div>
              </div>
              <span style={{ fontSize: 12, background: t.status === 'Active' ? '#dcfce7' : '#f1f5f9', color: t.status === 'Active' ? '#16a34a' : '#64748b', padding: '2px 8px', borderRadius: 20, fontWeight: 600 }}>{t.status}</span>
              <button onClick={() => openEditType(t)} style={{ background: 'none', border: 'none', color: '#3b82f6', cursor: 'pointer', fontSize: 17 }}><MdEdit /></button>
              <button onClick={() => deleteType(t.id, t.name)} style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', fontSize: 17 }}><MdDelete /></button>
            </div>
          ))}
        </div>

        {/* Rooms */}
        <div style={{ background: '#fff', borderRadius: 12, padding: 24, flex: 1, minWidth: 300, boxShadow: '0 1px 4px rgba(0,0,0,0.08)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <h3 style={{ margin: 0, fontSize: 16 }}>Rooms</h3>
            <button onClick={openAddRoom} style={{ display: 'flex', alignItems: 'center', gap: 5, background: '#0d1b4b', color: '#fff', border: 'none', borderRadius: 7, padding: '8px 14px', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}><MdAdd /> Add Room</button>
          </div>
          {rooms.length === 0 && <p style={{ color: '#94a3b8', fontSize: 14, textAlign: 'center', padding: '20px 0' }}>No rooms yet</p>}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))', gap: 10 }}>
            {rooms.map(r => {
              const ss = STATUS_STYLE[r.status] || STATUS_STYLE.available;
              return (
                <div key={r.id} style={{ background: ss.bg, borderRadius: 10, padding: '14px 12px', textAlign: 'center', position: 'relative' }}>
                  <div style={{ fontSize: 20, fontWeight: 700, color: ss.color }}>Room {r.number}</div>
                  <div style={{ fontSize: 11, color: ss.color, marginTop: 2 }}>{r.type_name || 'No type'}</div>
                  <div style={{ fontSize: 11, color: ss.color }}>Floor {r.floor}</div>
                  <div style={{ fontSize: 11, fontWeight: 600, color: ss.color, marginTop: 4, textTransform: 'capitalize' }}>{r.status}</div>
                  <div style={{ display: 'flex', justifyContent: 'center', gap: 8, marginTop: 8 }}>
                    <button onClick={() => openEditRoom(r)} style={{ background: 'none', border: 'none', color: ss.color, cursor: 'pointer', fontSize: 16 }}><MdEdit /></button>
                    <button onClick={() => deleteRoom(r.id, r.number)} style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', fontSize: 16 }}><MdDelete /></button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Room Type Modal */}
      {showTypeModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
          <div style={{ background: '#fff', borderRadius: 16, padding: 28, width: 420, boxShadow: '0 24px 64px rgba(0,0,0,0.22)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <h3 style={{ margin: 0 }}>{editingType ? 'Edit Room Type' : 'Add Room Type'}</h3>
              <button onClick={() => setShowTypeModal(false)} style={{ background: 'none', border: 'none', fontSize: 22, cursor: 'pointer', color: '#64748b' }}><MdClose /></button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div><label style={labelStyle}>Name *</label><input autoFocus style={inputStyle} {...tf('name')} placeholder="e.g. Single, Double, Suite" /></div>
              <div><label style={labelStyle}>Rate Per Night ($) *</label><input type="number" min="0" step="0.01" style={inputStyle} {...tf('rate_per_night')} /></div>
              <div><label style={labelStyle}>Description</label><input style={inputStyle} {...tf('description')} /></div>
              <div><label style={labelStyle}>Status</label>
                <select style={inputStyle} {...tf('status')}><option>Active</option><option>Inactive</option></select>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 10, marginTop: 20 }}>
              <button onClick={saveType} disabled={loading} style={{ flex: 1, padding: '11px', background: '#0d1b4b', color: '#fff', border: 'none', borderRadius: 10, fontSize: 14, fontWeight: 600, cursor: 'pointer' }}>{loading ? 'Saving...' : editingType ? 'Update' : 'Add'}</button>
              <button onClick={() => setShowTypeModal(false)} style={{ padding: '11px 20px', background: '#f1f5f9', color: '#374151', border: 'none', borderRadius: 8, fontSize: 14, cursor: 'pointer' }}>Cancel</button>
            </div>
          </div>
        </div>
      )}

      {/* Room Modal */}
      {showRoomModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
          <div style={{ background: '#fff', borderRadius: 16, padding: 28, width: 380, boxShadow: '0 24px 64px rgba(0,0,0,0.22)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <h3 style={{ margin: 0 }}>{editingRoom ? 'Edit Room' : 'Add Room'}</h3>
              <button onClick={() => setShowRoomModal(false)} style={{ background: 'none', border: 'none', fontSize: 22, cursor: 'pointer', color: '#64748b' }}><MdClose /></button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div><label style={labelStyle}>Room Number *</label><input autoFocus style={inputStyle} {...rf('number')} placeholder="e.g. 101, A1" /></div>
              <div><label style={labelStyle}>Room Type</label>
                <select style={inputStyle} {...rf('room_type_id')}>
                  <option value="">— Select type —</option>
                  {types.map(t => <option key={t.id} value={t.id}>{t.name} (${parseFloat(t.rate_per_night||0).toFixed(2)}/night)</option>)}
                </select>
              </div>
              <div><label style={labelStyle}>Floor</label><input type="number" min="1" style={inputStyle} {...rf('floor')} /></div>
            </div>
            <div style={{ display: 'flex', gap: 10, marginTop: 20 }}>
              <button onClick={saveRoom} disabled={loading} style={{ flex: 1, padding: '11px', background: '#0d1b4b', color: '#fff', border: 'none', borderRadius: 10, fontSize: 14, fontWeight: 600, cursor: 'pointer' }}>{loading ? 'Saving...' : editingRoom ? 'Update' : 'Add Room'}</button>
              <button onClick={() => setShowRoomModal(false)} style={{ padding: '11px 20px', background: '#f1f5f9', color: '#374151', border: 'none', borderRadius: 8, fontSize: 14, cursor: 'pointer' }}>Cancel</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
