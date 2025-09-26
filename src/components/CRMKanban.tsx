// src/components/CRMKanban.tsx (VERSÃO FINAL E SIMPLIFICADA)

import React, { useState, useMemo, useEffect, useRef, useContext, useReducer } from 'react';
import { useQuery, useMutation, useQueryClient, UseMutationResult } from '@tanstack/react-query';
import { produce, WritableDraft } from 'immer';

// Componentes UI
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";

// Ícones
import { Search, Trash2, FileText, X, AlertTriangle } from 'lucide-react';

// Dnd-Kit e Tipos
import { DndContext, closestCenter, DragOverlay, useSensor, useSensors, PointerSensor, DragStartEvent, DragEndEvent } from '@dnd-kit/core';
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

// API e Tipos
import { fetchClients, updateClientStatus, deleteClient } from '@/services/api';
import type { Client } from '@/types';

// --- Sistema de Notificações (Toast) ---
const ToastContext = React.createContext<React.Dispatch<any> | null>(null);
function toastReducer(state: any[], action: any) {
    switch (action.type) {
        case 'ADD_TOAST': return [...state, action.payload];
        case 'REMOVE_TOAST': return state.filter(t => t.id !== action.id);
        default: return state;
    }
}
const Toaster = ({ toasts, dispatch }: { toasts: any[], dispatch: React.Dispatch<any> }) => {
    const variantClasses: {[key: string]: string} = { default: 'bg-background text-foreground border', destructive: 'bg-destructive text-destructive-foreground border-destructive' };
    return (
        <div className="fixed bottom-0 right-0 p-6 space-y-2 z-[100]">
            {toasts.map((toast: any) => (
                <div key={toast.id} className={`p-4 rounded-md shadow-lg flex items-start gap-4 w-80 md:w-96 ${variantClasses[toast.variant || 'default']}`}>
                    <div className="flex-grow">
                        {toast.title && <h3 className="font-semibold">{toast.title}</h3>}
                        {toast.description && <p className="text-sm opacity-90">{toast.description}</p>}
                    </div>
                    <button onClick={() => dispatch({ type: 'REMOVE_TOAST', id: toast.id })} className="p-1 rounded-full hover:bg-white/10">
                        <X className="h-4 w-4" />
                    </button>
                </div>
            ))}
        </div>
    );
};
const ToastProvider = ({ children }: { children: React.ReactNode }) => {
    const [state, dispatch] = useReducer(toastReducer, []);
    return (
        <ToastContext.Provider value={dispatch}>
            {children}
            <Toaster toasts={state} dispatch={dispatch} />
        </ToastContext.Provider>
    );
};
const useToast = () => {
    const dispatch = useContext(ToastContext);
    if (!dispatch) { throw new Error('useToast must be used within a ToastProvider'); }
    return {
        toast: ({ title, description, variant = 'default', duration = 5000 }: { title?: string, description?: string, variant?: 'default' | 'destructive', duration?: number }) => {
            const id = Date.now();
            dispatch({ type: 'ADD_TOAST', payload: { id, title, description, variant } });
            setTimeout(() => { dispatch({ type: 'REMOVE_TOAST', id }); }, duration);
        },
    };
};

const KANBAN_COLUMNS = [
    { id: "leed_recebido", name: "Novo Lead" },
    { id: "finalizado", name: "Atendimento Finalizado" },
];

const getClientColumnId = (state: string | undefined): string => {
    if (!state) return "leed_recebido";
    const columnExists = KANBAN_COLUMNS.some(col => col.id === state);
    return columnExists ? state : "leed_recebido";
};

// --- Componente do Card do Cliente ---
function ClientCard({ client, onDelete, onViewDetails }: { client: Client, onDelete: (id: string) => void, onViewDetails: () => void }) {
    const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: client.chat_id });
    const style = { transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.5 : 1, zIndex: isDragging ? 10 : 0 };
    
    return (
        <Card ref={setNodeRef} style={style} {...attributes} className="touch-none bg-white/80 backdrop-blur-sm shadow-md hover:shadow-lg w-full max-w-full">
            <CardContent className="p-3 space-y-2 relative">
                <div {...listeners} className="cursor-grab active:cursor-grabbing pr-12 xs:pr-16">
                    <h4 className="font-semibold text-sm xs:text-base truncate">{client.name || "Cliente sem nome"}</h4>
                    <p className="text-xs xs:text-sm text-muted-foreground truncate">{client.phone}</p>
                </div>
                <div className="absolute top-1 right-1 flex flex-col xs:flex-row items-center gap-1">
                    <Button variant="ghost" size="icon" className="h-6 w-6" onClick={onViewDetails}>
                        <FileText className="h-3 w-3" />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-6 w-6 text-destructive/80 hover:text-destructive" onClick={(e) => { e.stopPropagation(); onDelete(client.chat_id); }}>
                        <Trash2 className="h-3 w-3" />
                    </Button>
                </div>
            </CardContent>
        </Card>
    );
}

// --- Componente Principal do CRM ---
function CRMKanbanContent() {
    const [searchTerm, setSearchTerm] = useState('');
    const [activeClient, setActiveClient] = useState<Client | null>(null);
    const [detailedClient, setDetailedClient] = useState<Client | null>(null);
    const { toast } = useToast();
    const queryClient = useQueryClient();
    const [clientToDelete, setClientToDelete] = useState<string | null>(null);
    const columnRefs = useRef<{ [key: string]: HTMLDivElement | null }>({});
    
    const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }));
    
    const { data: clients = [], isLoading, error } = useQuery<Client[]>({
        queryKey: ['clients'],
        queryFn: fetchClients,
    });

    const updateStatusMutation = useMutation<Client, Error, { chatId: string; newState: string }>({
        mutationFn: updateClientStatus,
        onSuccess: () => {
            toast({ title: "Sucesso", description: "Cliente movido." });
            queryClient.invalidateQueries({ queryKey: ['clients'] });
        },
        onError: (err: Error) => toast({ title: "Erro", description: err.message, variant: 'destructive' }),
    });

    const deleteMutation = useMutation<string, Error, string>({
        mutationFn: deleteClient,
        onSuccess: (chatId: string) => {
            toast({ title: "Sucesso", description: "Cliente deletado." });
            queryClient.setQueryData<Client[]>(['clients'], (oldData) => (oldData || []).filter((c) => c.chat_id !== chatId));
            if (detailedClient?.chat_id === chatId) setDetailedClient(null);
        },
        onError: (err: Error) => toast({ title: "Erro", description: err.message, variant: 'destructive' }),
    });

    const filteredClients = useMemo(() =>
        clients.filter(c => (c.name?.toLowerCase() || '').includes(searchTerm.toLowerCase())),
        [clients, searchTerm]
    );

    const columns = useMemo(() => {
        const data: { [key: string]: Client[] } = Object.fromEntries(KANBAN_COLUMNS.map(col => [col.id, []]));
        filteredClients.forEach(client => {
            const columnId = getClientColumnId(client.state);
            data[columnId]?.push(client);
        });
        return KANBAN_COLUMNS.map(col => ({ ...col, clients: data[col.id] || [] }));
    }, [filteredClients]);

    function handleDragStart(event: DragStartEvent) {
        const client = clients.find(c => c.chat_id === event.active.id);
        if (client) {
            setActiveClient(client);
        }
    }

    function handleDragEnd(event: DragEndEvent) {
        const { active, over } = event;
        setActiveClient(null);
        if (over && active.id !== over.id) {
            const overIsColumn = KANBAN_COLUMNS.some(col => col.id === over.id);
            if (overIsColumn) {
                const client = clients.find(c => c.chat_id === active.id);
                const currentStatus = getClientColumnId(client?.state);
                if (currentStatus !== over.id) {
                    updateStatusMutation.mutate({ chatId: String(active.id), newState: String(over.id) });
                }
            }
        }
    }

    const handleDeleteRequest = (chatId: string) => setClientToDelete(chatId);
    const handleConfirmDelete = () => {
        if (clientToDelete) {
            deleteMutation.mutate(clientToDelete);
            setClientToDelete(null);
        }
    };

    if (isLoading) return <div className="p-6">Carregando CRM...</div>;
    if (error) return <div className="p-6 text-destructive">Erro ao carregar dados: {error.message}</div>;

    return (
        <>
            <div className="space-y-6 p-4 md:p-6">
                <h1 className="text-2xl md:text-3xl font-bold">CRM - Funil de Vendas</h1>
                <div className="relative max-w-md">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground w-4 h-4" />
                    <Input placeholder="Buscar clientes..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="pl-10 focus-visible:ring-amber-500/20"/>
                </div>
                <DndContext sensors={sensors} onDragStart={handleDragStart} onDragEnd={handleDragEnd} collisionDetection={closestCenter}>
                    <div className="w-full overflow-x-auto pb-4 scroll-smooth">
                        <div className="flex gap-4 md:gap-6 items-start">
                            {columns.map((column) => (
                                <div 
                                    key={column.id} 
                                    ref={el => { if(el) columnRefs.current[column.id] = el }}
                                    className="flex-shrink-0 w-[calc(100%-2rem)] sm:w-72 overflow-x-hidden box-border"
                                >
                                    <SortableContext id={column.id} items={column.clients.map(c => c.chat_id)} strategy={verticalListSortingStrategy}>
                                        <div className="flex flex-col gap-4 p-4 bg-muted/50 rounded-lg h-full">
                                            <div className="flex items-center justify-between">
                                                <h3 className="font-semibold text-sm md:text-base truncate">{column.name}</h3>
                                                <Badge variant="secondary">{column.clients.length}</Badge>
                                            </div>
                                            <ScrollArea className="h-[calc(100vh-22rem)]">
                                                <div className="flex-1 space-y-3 pr-3">
                                                    {column.clients.length > 0 ? (
                                                        column.clients.map((client) => (
                                                            <ClientCard key={client.chat_id} client={client} onDelete={handleDeleteRequest} onViewDetails={() => setDetailedClient(client)} />
                                                        ))
                                                    ) : ( <div className="h-full flex items-center justify-center text-sm text-muted-foreground">Nenhum lead</div> )}
                                                </div>
                                            </ScrollArea>
                                        </div>
                                    </SortableContext>
                                </div>
                            ))}
                        </div>
                    </div>
                    <DragOverlay>{activeClient ? <ClientCard client={activeClient} onDelete={() => { }} onViewDetails={() => { }} /> : null}</DragOverlay>
                </DndContext>
            </div>
            {/* Modal de Detalhes (simplificado) */}
            {detailedClient && (
                <Dialog open={!!detailedClient} onOpenChange={() => setDetailedClient(null)}>
                    <DialogContent>
                        <DialogHeader>
                            <DialogTitle>{detailedClient.name}</DialogTitle>
                            <DialogDescription>{detailedClient.phone}</DialogDescription>
                        </DialogHeader>
                        <div className="py-4">
                           <p>Mais detalhes sobre o cliente podem ser adicionados aqui.</p>
                        </div>
                    </DialogContent>
                </Dialog>
            )}
            <Dialog open={!!clientToDelete} onOpenChange={() => setClientToDelete(null)}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2"><AlertTriangle className="text-destructive" />Confirmar Exclusão</DialogTitle>
                        <DialogDescription>Você tem certeza que deseja excluir este cliente? Esta ação é irreversível.</DialogDescription>
                    </DialogHeader>
                    <DialogFooter className="mt-4">
                        <Button variant="outline" onClick={() => setClientToDelete(null)}>Cancelar</Button>
                        <Button variant="destructive" onClick={handleConfirmDelete}>Sim, Excluir</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}

export function CRMKanban() {
    return (
        <ToastProvider>
            <CRMKanbanContent />
        </ToastProvider>
    );
}

export default CRMKanban;