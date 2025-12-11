import React, { useEffect } from 'react';
import { useQueueStore } from '../stores/queueStore';
import { supabase } from '@shared/lib/supabase';
import { SkipForward, Trash2, GripVertical } from 'lucide-react';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  useSortable
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

function SortableQueueItem({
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
  const isNowPlaying = index === 0;

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`flex items-center gap-3 p-3 rounded ${
        isNowPlaying ? 'bg-blue-900' : 'bg-gray-800'
      } hover:bg-gray-700`}
    >
      {!isNowPlaying && (
        <div {...attributes} {...listeners} className="cursor-grab active:cursor-grabbing">
          <GripVertical className="w-5 h-5 text-gray-400" />
        </div>
      )}
      <img alt="" src={item.media.thumbnail_url} className="w-16 h-16 object-cover rounded" />
      <div className="flex-1 min-w-0">
        <div className="font-semibold text-white truncate">
          {isNowPlaying && <span className="text-blue-300 mr-2">♪ NOW PLAYING</span>}
          {item.media.title}
        </div>
        <div className="text-sm text-gray-400 truncate">{item.media.artist}</div>
        <div className="text-xs text-gray-500">
          {Math.floor(item.media.duration_sec / 60)}:
          {(item.media.duration_sec % 60).toString().padStart(2, '0')}
        </div>
      </div>
      {!isNowPlaying && (
        <button onClick={() => onRemove(item.id)} className="p-2 text-red-400 hover:text-red-300">
          <Trash2 className="w-5 h-5" />
        </button>
      )}
    </div>
  );
}

export function Queue() {
  const { items, loading, error, fetchQueue, removeFromQueue, reorderQueue, skipToNext, clearQueue } =
    useQueueStore();

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  useEffect(() => {
    fetchQueue();
    const channel = supabase
      .channel('queue-changes')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'queue_items' },
        () => fetchQueue()
      )
      .subscribe();
    return () => {
      channel.unsubscribe();
    };
  }, [fetchQueue]);

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = items.findIndex((item) => item.id === active.id);
    const newIndex = items.findIndex((item) => item.id === over.id);
    if (oldIndex === 0 || newIndex === 0) return;
    reorderQueue(oldIndex, newIndex);
  }

  if (loading && items.length === 0) {
    return <div className="text-white p-4">Loading queue...</div>;
  }

  if (error) {
    return <div className="text-red-400 p-4">Error: {error}</div>;
  }

  return (
    <div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
      <div className="flex justify-between items-center mb-4">
        <h2 className="text-xl font-bold text-white">Queue ({items.length})</h2>
        <div className="flex gap-2">
          <button
            onClick={skipToNext}
            className="px-3 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded flex items-center gap-2"
          >
            <SkipForward className="w-4 h-4" />
            Skip
          </button>
          <button
            onClick={clearQueue}
            className="px-3 py-1 bg-gray-800 hover:bg-gray-700 text-white rounded border border-gray-700"
          >
            Clear
          </button>
        </div>
      </div>
      {items.length === 0 ? (
        <div className="text-gray-400 text-center py-8">Queue is empty. Add some tracks!</div>
      ) : (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext items={items.map((item) => item.id)} strategy={verticalListSortingStrategy}>
            <div className="space-y-2">
              {items.map((item, index) => (
                <SortableQueueItem key={item.id} item={item} index={index} onRemove={removeFromQueue} />
              ))}
            </div>
          </SortableContext>
        </DndContext>
      )}
    </div>
  );
}

