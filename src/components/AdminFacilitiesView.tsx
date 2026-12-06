import React, { useState, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { Facility, FacilityType } from '../types';
import { 
  Building2, 
  PlusCircle, 
  Users, 
  MapPin, 
  Clock, 
  Search, 
  Settings, 
  Edit3, 
  Trash2, 
  CheckCircle2, 
  AlertCircle, 
  ShieldAlert, 
  Filter, 
  Layers,
  Wrench,
  X,
  ExternalLink,
  CalendarCheck2,
  KeyRound,
  Lock,
  UserPlus,
} from 'lucide-react';
import { formatOperatingHours, TIME_OPTIONS } from '../utils/timeFormat';
import { getFacilityTypeIcon } from '../utils/facilityIcons';
import { FACILITY_IMAGES } from '../data/facilityImages';
import { ResilientImage } from './ResilientImage';

const FACILITY_TYPES: FacilityType[] = [
  'Lecture Room',
  'Lecture Hall',
  'Computer Laboratory',
  'Conference Room',
  'University Auditorium',
  'Student Activity Room',
  'Multimedia Presentation Hall',
  'Gymnasium',
  'Open Court',
];

const PRESET_IMAGES = [
  { label: 'Lecture Hall', url: FACILITY_IMAGES.lectureHall },
  { label: 'Computer Lab', url: FACILITY_IMAGES.computingLab },
  { label: 'Conference Room', url: FACILITY_IMAGES.boardroom },
  { label: 'Auditorium', url: FACILITY_IMAGES.auditorium },
  { label: 'Activity Complex', url: FACILITY_IMAGES.multipurposeHall },
  { label: 'Sports Arena', url: FACILITY_IMAGES.sportsArena },
  { label: 'Engineering Lab', url: FACILITY_IMAGES.engineeringLab },
  { label: 'Tennis Courts', url: FACILITY_IMAGES.tennisCourts },
];

export const AdminFacilitiesView: React.FC = () => {
  const {
    currentInstitution,
    handledFacilities,
    lockedFacilities,
    facilityPermissions,
    addFacility,
    updateFacility,
    deleteFacility,
    unlockFacilityWithAccessCode,
    setFacilityAccessCode,
    grantFacilityPermission,
    revokeFacilityPermission,
    addToast
  } = useApp();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedType, setSelectedType] = useState<string>('all');
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingFacility, setEditingFacility] = useState<Facility | null>(null);
  const [deletingFacility, setDeletingFacility] = useState<Facility | null>(null);

  // Unlock / Share Access Code / Grant Permission Modal State
  const [unlockModalFacility, setUnlockModalFacility] = useState<Facility | null>(null);
  const [unlockCodeInput, setUnlockCodeInput] = useState('');
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [isUnlocking, setIsUnlocking] = useState(false);

  const [manageAccessFacility, setManageAccessFacility] = useState<Facility | null>(null);
  const [newFacilityCode, setNewFacilityCode] = useState('');
  const [grantEmailInput, setGrantEmailInput] = useState('');
  const [grantNameInput, setGrantNameInput] = useState('');
  const [isSavingAccess, setIsSavingAccess] = useState(false);

  // Add Facility Form State
  const [name, setName] = useState('');
  const [type, setType] = useState<FacilityType>('Lecture Room');
  const [building, setBuilding] = useState('');
  const [floor, setFloor] = useState('');
  const [capacity, setCapacity] = useState<number>(40);
  const [equipmentInput, setEquipmentInput] = useState('');
  const [openTime, setOpenTime] = useState('08:00');
  const [closeTime, setCloseTime] = useState('18:00');
  const [days, setDays] = useState('Monday – Friday');
  const [rulesInput, setRulesInput] = useState('');
  const [requirementsInput, setRequirementsInput] = useState('');
  const [imageUrl, setImageUrl] = useState(PRESET_IMAGES[0].url);
  const [description, setDescription] = useState('');

  // Metrics scoped to handled facilities
  const totalCount = handledFacilities.length;
  const activeCount = handledFacilities.filter((f) => f.status !== 'inactive').length;
  const totalCapacity = handledFacilities.reduce((sum, f) => sum + f.capacity, 0);

  const filteredFacilities = useMemo(() => {
    return handledFacilities.filter((f) => {
      const matchesSearch = 
        f.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        f.building.toLowerCase().includes(searchQuery.toLowerCase()) ||
        f.equipment.some((eq) => eq.toLowerCase().includes(searchQuery.toLowerCase()));
      const matchesType = selectedType === 'all' || f.type === selectedType;
      return matchesSearch && matchesType;
    });
  }, [handledFacilities, searchQuery, selectedType]);

  const filteredLockedFacilities = useMemo(() => {
    return lockedFacilities.filter((f) => {
      const matchesSearch =
        f.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        f.building.toLowerCase().includes(searchQuery.toLowerCase()) ||
        f.equipment.some((eq) => eq.toLowerCase().includes(searchQuery.toLowerCase()));
      const matchesType = selectedType === 'all' || f.type === selectedType;
      return matchesSearch && matchesType;
    });
  }, [lockedFacilities, searchQuery, selectedType]);

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !building.trim() || capacity <= 0) {
      addToast('error', 'Missing Data', 'Please provide a valid facility name, building, and capacity.');
      return;
    }

    const equipmentList = equipmentInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const rulesList = rulesInput
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);

    const reqsList = requirementsInput
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);

    addFacility({
      institutionId: currentInstitution.id,
      name: name.trim(),
      type,
      building: building.trim(),
      floor: floor.trim() || 'Ground Floor',
      capacity: Number(capacity),
      equipment: equipmentList.length > 0 ? equipmentList : ['Air Conditioning', 'Standard Whiteboard'],
      operatingHours: {
        open: openTime,
        close: closeTime,
        days: days || 'Monday – Friday',
      },
      rules: rulesList.length > 0 ? rulesList : ['Keep clean after use.', 'Switch off all equipment before leaving.'],
      bookingRequirements: reqsList.length > 0 ? reqsList : ['Department endorsement required.'],
      imageUrl: imageUrl || PRESET_IMAGES[0].url,
      description: description.trim() || `${type} venue located at ${building}.`,
      status: 'active',
    });

    // Reset
    setName('');
    setBuilding('');
    setFloor('');
    setCapacity(40);
    setEquipmentInput('');
    setRulesInput('');
    setRequirementsInput('');
    setDescription('');
    setShowAddModal(false);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingFacility) return;

    updateFacility(editingFacility.id, editingFacility);
    setEditingFacility(null);
  };

  return (
    <div className="space-y-6 py-2">
      {/* Notion Document Header */}
      <div className="border-b border-slate-200 pb-5 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
            <span className="font-semibold text-[#0077C8]">{currentInstitution.shortName} Facilities Office</span>
            <span aria-hidden="true">·</span>
            <span>Inventory Management</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-950 tracking-tight">
            Campus Spaces &amp; Facility Catalog
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 max-w-2xl">
            Configure room capacities, equipment specifications, operating hours, and usage rules for {currentInstitution.name}.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowAddModal(true)}
          className="px-4 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-all flex items-center gap-2 cursor-pointer active:scale-[0.98] self-start md:self-auto shrink-0"
        >
          <PlusCircle className="w-4 h-4 text-emerald-400" />
          <span>Add Campus Facility</span>
        </button>
      </div>

      {/* Linear Hairline Metrics Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 bg-slate-200 gap-px rounded-xl overflow-hidden border border-slate-200">
        <div className="p-4 bg-white">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">Total Spaces</span>
          <span className="text-2xl font-extrabold text-slate-950 font-mono tabular-nums block mt-0.5">{totalCount}</span>
          <span className="text-[11px] text-slate-500 block mt-0.5">Under {currentInstitution.shortName} management</span>
        </div>
        <div className="p-4 bg-white">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">Active Venues</span>
          <span className="text-2xl font-extrabold text-emerald-700 font-mono tabular-nums block mt-0.5">{activeCount}</span>
          <span className="text-[11px] text-slate-500 block mt-0.5">Available for scheduling</span>
        </div>
        <div className="p-4 bg-white">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">Total Seating Capacity</span>
          <span className="text-2xl font-extrabold text-[#0077C8] font-mono tabular-nums block mt-0.5">{totalCapacity}</span>
          <span className="text-[11px] text-slate-500 block mt-0.5">Concurrent campus seats</span>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col md:flex-row gap-3 items-center justify-between">
        <div className="relative w-full md:w-96">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search by name, building, equipment..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-800"
          />
        </div>

        <div className="flex items-center gap-2 overflow-x-auto w-full md:w-auto pb-1 md:pb-0 text-xs">
          <button
            onClick={() => setSelectedType('all')}
            className={`px-3 py-1.5 rounded-lg font-semibold shrink-0 transition-colors cursor-pointer ${
              selectedType === 'all' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            All Types
          </button>
          {FACILITY_TYPES.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setSelectedType(t)}
              className={`px-3 py-1.5 rounded-lg font-semibold shrink-0 transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap ${
                selectedType === t ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {getFacilityTypeIcon(t, 'w-3.5 h-3.5 shrink-0')}
              <span>{t}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Handled Facilities Grid */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
            Facilities You Handle ({filteredFacilities.length})
          </h3>
          {lockedFacilities.length > 0 && (
            <span className="text-[11px] text-slate-500">
              {lockedFacilities.length} additional venue(s) in {currentInstitution.shortName} managed by other handlers
            </span>
          )}
        </div>

        {filteredFacilities.length === 0 ? (
          <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-8 text-center text-xs text-slate-500">
            No handled facilities match the current filter. Unlock another facility below if you have its access code.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredFacilities.map((fac) => (
              <div key={fac.id} className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden flex flex-col">
                <div className="relative aspect-[3/2] bg-slate-900 overflow-hidden">
                  <ResilientImage
                    src={fac.imageUrl}
                    alt={fac.name}
                    className="w-full h-full object-cover"
                    fallbackLabel={fac.name}
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-transparent to-transparent" />
                  <div className="absolute bottom-3 left-3.5 right-3.5 flex items-center justify-between text-xs text-white">
                    <span className="text-[11px] font-semibold text-white/95 truncate inline-flex items-center gap-1.5">
                      {getFacilityTypeIcon(fac.type, 'w-3.5 h-3.5 shrink-0')}
                      <span className="truncate">{fac.type}</span>
                    </span>
                    <span
                      className={`text-[10px] font-bold uppercase tracking-wider ${
                        fac.status === 'active' || !fac.status
                          ? 'text-emerald-300'
                          : fac.status === 'maintenance'
                          ? 'text-amber-300'
                          : 'text-slate-300'
                      }`}
                    >
                      {fac.status || 'Active'}
                    </span>
                  </div>
                </div>

                <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-bold text-slate-950 text-base leading-snug">
                        {fac.name}
                      </h3>
                      <div className="flex items-center gap-1 text-xs text-slate-700 font-mono font-bold tabular-nums shrink-0">
                        <Users className="w-3.5 h-3.5 text-slate-400" />
                        <span>{fac.capacity}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 text-xs text-slate-600">
                      <MapPin className="w-3.5 h-3.5 text-slate-600 shrink-0" aria-hidden="true" />
                      <span>{fac.building} · {fac.floor}</span>
                    </div>

                    <div className="flex items-center gap-1.5 text-xs text-slate-600 tabular-nums">
                      <Clock className="w-3.5 h-3.5 text-slate-600 shrink-0" aria-hidden="true" />
                      <span>{formatOperatingHours(fac.operatingHours.open, fac.operatingHours.close, fac.operatingHours.days)}</span>
                    </div>

                    <div className="pt-2 border-t border-slate-100 text-[11px] text-slate-600">
                      {fac.equipment.slice(0, 3).join(' · ')}
                      {fac.equipment.length > 3 ? ` · +${fac.equipment.length - 3} more` : ''}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setEditingFacility(fac)}
                        className="flex items-center gap-1 text-xs font-semibold text-slate-700 hover:text-[#005A9C] transition-colors cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Edit</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setManageAccessFacility(fac);
                          setNewFacilityCode('');
                          setGrantEmailInput('');
                          setGrantNameInput('');
                        }}
                        className="flex items-center gap-1 text-xs font-semibold text-purple-700 hover:text-purple-900 transition-colors cursor-pointer"
                        title="Set facility unlock code or grant handler permission"
                      >
                        <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Code &amp; Access</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          updateFacility(fac.id, {
                            status: fac.status === 'active' || !fac.status ? 'maintenance' : 'active',
                          });
                        }}
                        aria-label={fac.status === 'maintenance' ? `Set ${fac.name} active` : `Mark ${fac.name} under maintenance`}
                        className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs transition-colors cursor-pointer"
                        title={fac.status === 'maintenance' ? 'Set Active' : 'Mark Maintenance'}
                      >
                        <Wrench className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setDeletingFacility(fac)}
                        aria-label={`Delete ${fac.name}`}
                        className="p-1.5 rounded-lg border border-slate-200 hover:border-red-300 hover:bg-red-50 text-red-700 text-xs transition-colors cursor-pointer"
                        title="Delete space"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Other Facilities in School (Locked) */}
      {filteredLockedFacilities.length > 0 && (
        <div className="space-y-3 pt-4 border-t border-slate-200">
          <div>
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
              <span>Other Facilities in {currentInstitution.shortName} (Locked · {filteredLockedFacilities.length})</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Handled by other personnel at {currentInstitution.shortName}. Enter the facility access code or obtain permission from an active handler to manage these spaces.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredLockedFacilities.map((fac) => (
              <div
                key={fac.id}
                className="bg-slate-50/70 rounded-2xl border border-slate-200 p-5 flex flex-col justify-between space-y-4"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-amber-800 bg-amber-100 px-2 py-0.5 rounded border border-amber-200 inline-flex items-center gap-1 mb-1">
                        <Lock className="w-2.5 h-2.5" aria-hidden="true" />
                        Locked · Other Handler
                      </span>
                      <h4 className="font-bold text-slate-900 text-sm leading-snug">{fac.name}</h4>
                    </div>
                    <span className="text-xs font-mono font-bold text-slate-600 shrink-0">
                      {fac.capacity} seats
                    </span>
                  </div>

                  <p className="text-xs text-slate-600">
                    {fac.building} · {fac.floor} · {fac.type}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setUnlockModalFacility(fac);
                    setUnlockCodeInput('');
                    setUnlockError(null);
                  }}
                  className="w-full py-2 px-3 rounded-xl bg-white hover:bg-blue-50 border border-slate-300 hover:border-[#0077C8] text-xs font-bold text-slate-800 hover:text-[#0077C8] flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Unlock with Access Code</span>
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Add Facility Modal */}
      {showAddModal && (
        <div
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowAddModal(false);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="add-facility-modal-title"
            className="bg-white rounded-2xl max-w-xl w-full border border-slate-200 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150"
          >
            <div className="p-6 bg-slate-900 text-white flex items-center justify-between">
              <div>
                <h3 id="add-facility-modal-title" className="text-base font-bold">Add Campus Facility</h3>
                <p className="text-xs text-slate-300 mt-0.5">Enrolling new bookable space in {currentInstitution.shortName}.</p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                aria-label="Close add facility modal"
                className="p-1.5 text-slate-300 hover:text-white rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleAddSubmit} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2 space-y-1">
                  <label htmlFor="add-fac-name" className="text-xs font-bold text-slate-700">Space Name *</label>
                  <input
                    id="add-fac-name"
                    type="text"
                    required
                    placeholder="e.g. Multimedia Presentation Hall B"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-800"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="add-fac-type" className="text-xs font-bold text-slate-700">Type *</label>
                  <select
                    id="add-fac-type"
                    value={type}
                    onChange={(e) => setType(e.target.value as FacilityType)}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-800"
                  >
                    {FACILITY_TYPES.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1 col-span-2">
                  <label htmlFor="add-fac-building" className="text-xs font-bold text-slate-700">Building *</label>
                  <input
                    id="add-fac-building"
                    type="text"
                    required
                    placeholder="e.g. Technology & Engineering Wing"
                    value={building}
                    onChange={(e) => setBuilding(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-800"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="add-fac-capacity" className="text-xs font-bold text-slate-700">Capacity *</label>
                  <input
                    id="add-fac-capacity"
                    type="number"
                    min="1"
                    required
                    value={capacity}
                    onChange={(e) => setCapacity(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-800"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label htmlFor="add-fac-open" className="text-xs font-bold text-slate-700">Opening (AM/PM)</label>
                  <select
                    id="add-fac-open"
                    value={openTime}
                    onChange={(e) => setOpenTime(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg cursor-pointer"
                  >
                    {TIME_OPTIONS.map((opt) => (
                      <option key={`open-${opt.value}`} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label htmlFor="add-fac-close" className="text-xs font-bold text-slate-700">Closing (AM/PM)</label>
                  <select
                    id="add-fac-close"
                    value={closeTime}
                    onChange={(e) => setCloseTime(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg cursor-pointer"
                  >
                    {TIME_OPTIONS.map((opt) => (
                      <option key={`close-${opt.value}`} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label htmlFor="add-fac-days" className="text-xs font-bold text-slate-700">Operating Days</label>
                  <input
                    id="add-fac-days"
                    type="text"
                    value={days}
                    onChange={(e) => setDays(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label htmlFor="add-fac-equipment" className="text-xs font-bold text-slate-700">Equipment Available (comma-separated)</label>
                <input
                  id="add-fac-equipment"
                  type="text"
                  placeholder="Ceiling Projector, HDMI Podium, Sound System, Whiteboard"
                  value={equipmentInput}
                  onChange={(e) => setEquipmentInput(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="add-fac-rules" className="text-xs font-bold text-slate-700">Usage Rules (one per line)</label>
                <textarea
                  id="add-fac-rules"
                  rows={2}
                  placeholder="Turn off projector after use&#10;No beverages inside"
                  value={rulesInput}
                  onChange={(e) => setRulesInput(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white rounded-lg shadow-xs transition-colors cursor-pointer"
                >
                  Add Facility
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Modal */}
      {editingFacility && (
        <div
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditingFacility(null);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-facility-modal-title"
            className="bg-white rounded-2xl max-w-lg w-full border border-slate-200 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150"
          >
            <div className="p-6 bg-slate-900 text-white flex items-center justify-between">
              <div>
                <h3 id="edit-facility-modal-title" className="text-base font-bold">Edit Facility Specifications</h3>
                <p className="text-xs text-slate-300 mt-0.5">{editingFacility.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingFacility(null)}
                aria-label="Close edit facility modal"
                className="p-1.5 text-slate-300 hover:text-white rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="p-6 space-y-4">
              <div className="space-y-1">
                <label htmlFor="edit-fac-name" className="text-xs font-bold text-slate-700">Space Name</label>
                <input
                  id="edit-fac-name"
                  type="text"
                  value={editingFacility.name}
                  onChange={(e) => setEditingFacility({ ...editingFacility, name: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label htmlFor="edit-fac-capacity" className="text-xs font-bold text-slate-700">Capacity</label>
                  <input
                    id="edit-fac-capacity"
                    type="number"
                    value={editingFacility.capacity}
                    onChange={(e) => setEditingFacility({ ...editingFacility, capacity: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="edit-fac-status" className="text-xs font-bold text-slate-700">Operating Status</label>
                  <select
                    id="edit-fac-status"
                    value={editingFacility.status || 'active'}
                    onChange={(e) => setEditingFacility({ ...editingFacility, status: e.target.value as any })}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                  >
                    <option value="active">Active &amp; Available</option>
                    <option value="maintenance">Under Maintenance</option>
                    <option value="inactive">Suspended / Inactive</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label htmlFor="edit-fac-building" className="text-xs font-bold text-slate-700">Building / Location</label>
                <input
                  id="edit-fac-building"
                  type="text"
                  value={editingFacility.building}
                  onChange={(e) => setEditingFacility({ ...editingFacility, building: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingFacility(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white rounded-lg shadow-xs transition-colors cursor-pointer"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Custom In-App Delete Confirmation Modal (replaces native confirm()) */}
      {deletingFacility && (
        <div
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDeletingFacility(null);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-facility-modal-title"
            className="bg-white rounded-xl max-w-md w-full border border-slate-200 shadow-2xl p-6 space-y-4"
          >
            <div className="flex items-center gap-2.5 text-red-700">
              <ShieldAlert className="w-5 h-5 shrink-0" aria-hidden="true" />
              <h3 id="delete-facility-modal-title" className="text-base font-bold text-slate-950">Remove Campus Facility</h3>
            </div>
            <p className="text-xs text-slate-700 leading-relaxed">
              Are you sure you want to remove <strong className="text-slate-900">{deletingFacility.name}</strong> from {currentInstitution.shortName}'s inventory?
            </p>
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setDeletingFacility(null)}
                className="px-3.5 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  deleteFacility(deletingFacility.id);
                  setDeletingFacility(null);
                }}
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer"
              >
                Remove Space
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Unlock Locked Facility with Access Code Modal */}
      {unlockModalFacility && (
        <div
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) setUnlockModalFacility(null);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="unlock-fac-modal-title"
            className="bg-white rounded-2xl max-w-md w-full border border-slate-200 shadow-2xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <KeyRound className="w-5 h-5 text-[#0077C8]" aria-hidden="true" />
                <h3 id="unlock-fac-modal-title" className="text-base font-bold text-slate-950">
                  Unlock {unlockModalFacility.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setUnlockModalFacility(null)}
                className="text-slate-500 hover:text-slate-900 cursor-pointer"
                aria-label="Close unlock modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-600">
              Enter the facility access code shared by an active handler of {unlockModalFacility.name} to gain handling access.
            </p>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setUnlockError(null);
                setIsUnlocking(true);
                const res = await unlockFacilityWithAccessCode(unlockModalFacility.id, unlockCodeInput);
                setIsUnlocking(false);
                if (res.success) {
                  setUnlockModalFacility(null);
                  setUnlockCodeInput('');
                } else {
                  setUnlockError(res.error || 'Invalid facility access code.');
                }
              }}
              className="space-y-3"
            >
              <div>
                <label htmlFor="fac-unlock-code" className="block text-xs font-bold text-slate-700 mb-1">
                  Facility Access Code
                </label>
                <input
                  id="fac-unlock-code"
                  type="password"
                  required
                  placeholder="Enter access code..."
                  value={unlockCodeInput}
                  onChange={(e) => setUnlockCodeInput(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                />
              </div>

              {unlockError && (
                <p role="alert" className="text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg p-2">
                  {unlockError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setUnlockModalFacility(null)}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isUnlocking || !unlockCodeInput.trim()}
                  className="px-4 py-2 rounded-lg bg-[#0077C8] hover:bg-[#0060a3] disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                >
                  {isUnlocking ? 'Verifying...' : 'Unlock Facility'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Manage Facility Access Code & Handler Permissions Modal */}
      {manageAccessFacility && (() => {
        const activePerms = facilityPermissions.filter(
          (p) => p.facilityId === manageAccessFacility.id && p.status === 'active'
        );
        return (
          <div
            role="presentation"
            onClick={(e) => {
              if (e.target === e.currentTarget) setManageAccessFacility(null);
            }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="manage-access-modal-title"
              className="bg-white rounded-2xl max-w-lg w-full border border-slate-200 shadow-2xl p-6 space-y-5 max-h-[85vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <h3 id="manage-access-modal-title" className="text-base font-bold text-slate-950">
                    Access Code &amp; Handler Permissions
                  </h3>
                  <p className="text-xs text-slate-500">{manageAccessFacility.name}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setManageAccessFacility(null)}
                  className="text-slate-500 hover:text-slate-900 cursor-pointer"
                  aria-label="Close access modal"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Set / Rotate Facility Access Code */}
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setIsSavingAccess(true);
                  const res = await setFacilityAccessCode(manageAccessFacility.id, newFacilityCode);
                  setIsSavingAccess(false);
                  if (res.success) setNewFacilityCode('');
                }}
                className="space-y-2.5 p-4 rounded-xl bg-slate-50 border border-slate-200"
              >
                <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-purple-700" aria-hidden="true" />
                  <span>Set / Rotate Facility Access Code</span>
                </div>
                <p className="text-[11px] text-slate-600">
                  Only personnel from {currentInstitution.shortName} who know this code (min. 4 characters) can unlock this facility.
                </p>
                <div className="flex gap-2">
                  <input
                    type="password"
                    required
                    minLength={4}
                    placeholder="Enter new access code..."
                    value={newFacilityCode}
                    onChange={(e) => setNewFacilityCode(e.target.value)}
                    className="flex-1 px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                  />
                  <button
                    type="submit"
                    disabled={isSavingAccess || newFacilityCode.trim().length < 4}
                    className="px-4 py-2 rounded-lg bg-purple-700 hover:bg-purple-800 disabled:opacity-50 text-white text-xs font-bold cursor-pointer shrink-0"
                  >
                    Save Code
                  </button>
                </div>
              </form>

              {/* Grant Permission Directly to Another Admin / Handler */}
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setIsSavingAccess(true);
                  const res = await grantFacilityPermission({
                    facilityId: manageAccessFacility.id,
                    granteeEmail: grantEmailInput,
                    granteeName: grantNameInput.trim(),
                  });
                  setIsSavingAccess(false);
                  if (res.success) {
                    setGrantEmailInput('');
                    setGrantNameInput('');
                  }
                }}
                className="space-y-2.5 p-4 rounded-xl bg-slate-50 border border-slate-200"
              >
                <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                  <UserPlus className="w-3.5 h-3.5 text-[#0077C8]" aria-hidden="true" />
                  <span>Permit Another Handler in {currentInstitution.shortName}</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="email"
                    required
                    placeholder="colleague@school.edu.ph"
                    value={grantEmailInput}
                    onChange={(e) => setGrantEmailInput(e.target.value)}
                    className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                  />
                  <input
                    type="text"
                    placeholder="Name (optional)"
                    value={grantNameInput}
                    onChange={(e) => setGrantNameInput(e.target.value)}
                    className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={isSavingAccess || !grantEmailInput.includes('@')}
                    className="px-4 py-2 rounded-lg bg-[#0077C8] hover:bg-[#0060a3] disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                  >
                    Grant Facility Permission
                  </button>
                </div>
              </form>

              {/* Active Granted / Unlocked Permissions */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  Permitted &amp; Code-Unlocked Personnel ({activePerms.length})
                </h4>
                {activePerms.length === 0 ? (
                  <p className="text-xs text-slate-500 italic">No delegated permissions or code unlocks yet.</p>
                ) : (
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                    {activePerms.map((perm) => (
                      <div key={perm.id} className="p-2.5 flex items-center justify-between gap-2 text-xs bg-white">
                        <div className="min-w-0">
                          <span className="font-bold text-slate-900 block truncate">
                            {perm.granteeName || perm.granteeEmail}
                          </span>
                          <span className="text-[11px] text-slate-500 block truncate">
                            {perm.granteeEmail} · {perm.grantType === 'access_code_unlock' ? 'Unlocked via code' : `Permitted by ${perm.grantedByName}`}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => revokeFacilityPermission(perm.id)}
                          className="text-xs font-bold text-red-600 hover:text-red-800 px-2 py-1 cursor-pointer shrink-0"
                        >
                          Revoke
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
