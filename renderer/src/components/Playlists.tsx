import React, { useEffect, useState } from 'react';
import { usePlaylistStore } from '../stores/playlistStore';
import {
  DndContext,
  closestCenter,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent
} from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Trash2, GripVertical, Plus } from 'lucide-react';

function SortableItem({
  item,
  index,
  onRemove
}: {
  item: any;
  index: number;
  onRemove: (id: string) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id
  });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1
  };
  return (
    <div
      ref={setNodeRef}
      style={style}
      className="flex items-center gap-3 p-3 rounded bg-gray-800 hover:bg-gray-700"
    >
      <div {...attributes} {...listeners} className="cursor-grab active:cursor-grabbing">
        <GripVertical className="w-5 h-5 text-gray-400" />
      </div>
      <img src={item.media.thumbnail_url} alt="" className="w-14 h-14 object-cover rounded" />
      <div className="flex-1 min-w-0">
        <div className="font-semibold text-white truncate">{item.media.title}</div>
        <div className="text-sm text-gray-400 truncate">{item.media.artist}</div>
      </div>
      <button onClick={() => onRemove(item.id)} className="p-2 text-red-400 hover:text-red-300">
        <Trash2 className="w-5 h-5" />
      </button>
    </div>
  );
}

export function Playlists() {
  const {
    playlists,
    items,
    loading,
    error,
    fetchPlaylists,
    createPlaylist,
    deletePlaylist,
    loadItems,
    addItem,
    removeItem,
    reorderItems
  } = usePlaylistStore();

  const [selectedPlaylist, setSelectedPlaylist] = useState<string | null>(null);
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [newPlaylistDescription, setNewPlaylistDescription] = useState('');
  const [newMediaId, setNewMediaId] = useState('');

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  useEffect(() => {
    fetchPlaylists();
  }, [fetchPlaylists]);

  useEffect(() => {
    if (selectedPlaylist) {
      loadItems(selectedPlaylist);
    }
  }, [selectedPlaylist, loadItems]);

  async function handleCreatePlaylist(e: React.FormEvent) {
    e.preventDefault();
    if (!newPlaylistName.trim()) return;
    await createPlaylist(newPlaylistName, newPlaylistDescription);
    setNewPlaylistName('');
    setNewPlaylistDescription('');
  }

  async function handleAddItem(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedPlaylist || !newMediaId.trim()) return;
    await addItem(selectedPlaylist, newMediaId.trim());
    setNewMediaId('');
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id || !selectedPlaylist) return;
    const from = items.findIndex((i) => i.id === active.id);
    const to = items.findIndex((i) => i.id === over.id);
    if (from === -1 || to === -1) return;
    reorderItems(selectedPlaylist, from, to);
  }

  return (
    <div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
      <div className="flex items-start gap-6 flex-col md:flex-row">
        <div className="md:w-1/3 w-full">
          <h2 className="text-xl font-bold text-white mb-2">Playlists</h2>
          <form onSubmit={handleCreatePlaylist} className="space-y-2 mb-4">
            <input
              value={newPlaylistName}
              onChange={(e) => setNewPlaylistName(e.target.value)}
              placeholder="Playlist name"
              className="w-full px-3 py-2 bg-gray-800 text-white rounded border border-gray-700"
            />
            <input
              value={newPlaylistDescription}
              onChange={(e) => setNewPlaylistDescription(e.target.value)}
              placeholder="Description (optional)"
              className="w-full px-3 py-2 bg-gray-800 text-white rounded border border-gray-700"
            />
            <button
              type="submit"
              className="w-full bg-blue-600 hover:bg-blue-700 text-white py-2 rounded flex items-center justify-center gap-2"
            >
              <Plus className="w-4 h-4" />
              Create Playlist
            </button>
          </form>
          <div className="space-y-2">
            {playlists.map((pl) => (
              <div
                key={pl.id}
                className={`p-3 rounded border ${
                  selectedPlaylist === pl.id ? 'border-blue-500 bg-gray-800' : 'border-gray-800 bg-gray-900'
                } flex items-center justify-between`}
              >
                <button
                  className="text-left text-white font-semibold flex-1"
                  onClick={() => setSelectedPlaylist(pl.id)}
                >
                  {pl.name}
                </button>
                <button
                  onClick={() => deletePlaylist(pl.id)}
                  className="text-red-400 hover:text-red-300 px-2"
                  title="Delete playlist"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
            {playlists.length === 0 && (
              <div className="text-gray-400 text-sm">No playlists yet. Create one above.</div>
            )}
          </div>
        </div>

        <div className="md:w-2/3 w-full">
          <div className="flex justify-between items-center mb-3">
            <div>
              <h3 className="text-lg font-semibold text-white">
                {selectedPlaylist ? 'Playlist Items' : 'Select a playlist'}
              </h3>
              {error && <div className="text-red-400 text-sm">{error}</div>}
            </div>
            {loading && <div className="text-gray-400 text-sm">Loading...</div>}
          </div>

          {selectedPlaylist && (
            <form onSubmit={handleAddItem} className="flex gap-2 mb-3">
              <input
                value={newMediaId}
                onChange={(e) => setNewMediaId(e.target.value)}
                placeholder="Media ID to add"
                className="flex-1 px-3 py-2 bg-gray-800 text-white rounded border border-gray-700"
              />
              <button
                type="submit"
                className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded flex items-center gap-2"
              >
                <Plus className="w-4 h-4" />
                Add
              </button>
            </form>
          )}

          {selectedPlaylist ? (
            items.length === 0 ? (
              <div className="text-gray-400 text-sm">No items yet.</div>
            ) : (
              <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
                <SortableContext items={items.map((item) => item.id)} strategy={verticalListSortingStrategy}>
                  <div className="space-y-2">
                    {items.map((item, index) => (
                      <SortableItem key={item.id} item={item} index={index} onRemove={(id) => removeItem(id, selectedPlaylist)} />
                    ))}
                  </div>
                </SortableContext>
              </DndContext>
            )
          ) : (
            <div className="text-gray-400 text-sm">Select a playlist to manage items.</div>
          )}
        </div>
      </div>
    </div>
  );
}

