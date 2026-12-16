import { create } from 'zustand';
import { EMPTY_FILTER, type RaceFilter, type SortKey } from '@/data/raceUtils';
import type { MapView } from '@/map/BaseMap';

interface MapUiState {
  filter: RaceFilter;
  sort: SortKey;
  hoverId: string | null;
  listOpen: boolean;
  filtersOpen: boolean;
  layersOpen: boolean;
  seasonTrip: boolean;
  view: MapView | null;
  setFilter: (p: Partial<RaceFilter>) => void;
  resetFilter: () => void;
  setSort: (s: SortKey) => void;
  setHover: (id: string | null) => void;
  setListOpen: (v: boolean) => void;
  setFiltersOpen: (v: boolean) => void;
  setLayersOpen: (v: boolean) => void;
  setSeasonTrip: (v: boolean) => void;
  setView: (v: MapView) => void;
}

export const useMapUi = create<MapUiState>((set) => ({
  filter: EMPTY_FILTER,
  sort: 'datum',
  hoverId: null,
  listOpen: true,
  filtersOpen: false,
  layersOpen: false,
  seasonTrip: true,
  view: null,
  setFilter: (p) => set((s) => ({ filter: { ...s.filter, ...p } })),
  resetFilter: () => set({ filter: EMPTY_FILTER }),
  setSort: (sort) => set({ sort }),
  setHover: (hoverId) => set({ hoverId }),
  setListOpen: (listOpen) => set({ listOpen }),
  setFiltersOpen: (filtersOpen) => set({ filtersOpen }),
  setLayersOpen: (layersOpen) => set({ layersOpen }),
  setSeasonTrip: (seasonTrip) => set({ seasonTrip }),
  setView: (view) => set({ view }),
}));
