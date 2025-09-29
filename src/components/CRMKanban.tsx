import React, { useState, useMemo, useEffect, useRef, useContext, useReducer } from 'react';
import { useQuery, useMutation, useQueryClient, UseMutationResult } from '@tanstack/react-query';
import { produce, WritableDraft } from 'immer';

// Componentes UI
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

// Ícones
import { Search, Trash2, FileText, Edit, Save, XCircle, X, Upload, AlertTriangle, ChevronLeft, ChevronRight, Loader2 } from 'lucide-react';

// Dnd-Kit e Tipos
import { DndContext, closestCenter, DragOverlay, useSensor, useSensors, PointerSensor, DragStartEvent, DragEndEvent } from '@dnd-kit/core';
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

// API e Tipos
import { fetchClients, fetchAvailableCars, updateClientStatus, updateClientDetails, deleteClient, uploadClientFile, deleteClientFile } from '@/services/api';
import type { Client, Car } from '@/types';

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

// --- Tipos Locais e Utilitários ---
interface FileWithPreview {
  file: File;
  preview: string;
}

const KANBAN_COLUMNS = [
    { id: "leed_recebido", name: "Novo Lead" },
    { id: "aguardando_interesse", name: "Aguardando Interesse" },
    { id: "aguardando_escolha_carro", name: "Aguardando Escolha" },
    { id: "aguardando_confirmacao_veiculo", name: "Aguardando Confirmação" },
    { id: "aguardando_opcao_pagamento", name: "Aguardando Pagamento" },
    { id: "dados_troca", name: "Dados de Troca" },
    { id: "dados_visita", name: "Dados de Visita" },
    { id: "dados_financiamento", name: "Dados de Financiamento" },
    { id: "finalizado", name: "Atendimento Finalizado" },
];

const parseCurrency = (value: string | number | undefined): number => {
    if (typeof value === 'number') return value;
    if (!value || typeof value !== 'string') return 0;
    const cleaned = String(value).replace(/R\$\s?/, '').replace(/\./g, '').replace(',', '.');
    const parsed = parseFloat(cleaned);
    return isNaN(parsed) ? 0 : parsed;
};

const toBRL = (value: string | number | undefined): string => {
    const number = parseCurrency(value);
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(number);
};

const getClientColumnId = (state: string | undefined): string => {
    if (!state) return "leed_recebido";
    const columnExists = KANBAN_COLUMNS.some(col => col.id === state);
    return columnExists ? state : "leed_recebido";
};

// --- Componente do Card do Cliente ---
function ClientCard({ client, onDelete, onViewDetails }: { client: Client, onDelete: (id: string) => void, onViewDetails: () => void }) {
    const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: client.chat_id });
    const style = { transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.5 : 1, zIndex: isDragging ? 10 : 0 };
    
    let interestedVehicleName = "Nenhum";
    if (client.bot_data?.interested_vehicles) {
        try {
            const vehicles = Array.isArray(client.bot_data.interested_vehicles) ? client.bot_data.interested_vehicles : JSON.parse(client.bot_data.interested_vehicles as any);
            interestedVehicleName = vehicles[0]?.nome || "Nenhum";
        } catch (e) {
            // Silently fail if JSON is malformed
        }
    }

    const dealTypeKey = client.bot_data?.deal_type || client.deal_type;
    const dealType = KANBAN_COLUMNS.find(c => c.id === dealTypeKey)?.name || "Não informado";

    return (
        <Card ref={setNodeRef} style={style} {...attributes} className="touch-none bg-white/80 backdrop-blur-sm shadow-md hover:shadow-lg w-full max-w-full">
            <CardContent className="p-3 space-y-2 relative">
                <div {...listeners} className="cursor-grab active:cursor-grabbing pr-12 xs:pr-16">
                    <h4 className="font-semibold text-sm xs:text-base truncate">{client.name || "Cliente sem nome"}</h4>
                    <p className="text-xs xs:text-sm text-muted-foreground truncate">{interestedVehicleName}</p>
                    <p className="text-xs xs:text-sm text-muted-foreground truncate">{dealType}</p>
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

const InfoRow = ({ label, children }: { label: string, children: React.ReactNode }) => (
    <div className="grid grid-cols-1 md:grid-cols-3 items-center gap-4 border-b py-2 last:border-none">
        <Label className="text-left md:text-right text-muted-foreground text-xs">{label}</Label>
        <div className="col-span-2">{children}</div>
    </div>
);

const renderFilePreview = (docPath: string, isEditing: boolean, onRemove: () => void) => {
    const isImage = /\.(jpg|jpeg|png|gif|webp)$/i.test(docPath);
    return (
        <div key={docPath} className="relative group">
            <a href={docPath} target="_blank" rel="noopener noreferrer" className="block w-full h-20 rounded overflow-hidden bg-zinc-100">
                {isImage ? (
                    <img src={docPath} alt="Preview" className="w-full h-full object-cover" />
                ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center text-center text-zinc-500 hover:bg-zinc-200">
                        <FileText className="h-8 w-8" />
                        <span className="text-xs mt-1 px-1 truncate">{docPath.split('/').pop()?.split('?')[0].slice(37)}</span>
                    </div>
                )}
            </a>
            {isEditing && (
                <Button size="icon" variant="destructive" className="absolute top-1 right-1 h-6 w-6 opacity-0 group-hover:opacity-100" onClick={onRemove}>
                    <X className="h-4 w-4" />
                </Button>
            )}
        </div>
    );
};

// --- Componente do Modal de Detalhes do Cliente ---
interface ClientDetailDialogProps {
  client: Client | null;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  updateMutation: UseMutationResult<Client, Error, { chatId: string; updatedData: Partial<Client> }, unknown>;
}

function ClientDetailDialog({ client, isOpen, onOpenChange, updateMutation }: ClientDetailDialogProps) {
    const { toast } = useToast();
    const [isEditing, setIsEditing] = useState(false);
    const [formData, setFormData] = useState<Partial<Client>>({});
    const [allCars, setAllCars] = useState<Car[]>([]);
    const [isLoadingCars, setIsLoadingCars] = useState(false);
    const [vehicleSearch, setVehicleSearch] = useState('');
    const [newDocs, setNewDocs] = useState<FileWithPreview[]>([]);
    const [removedDocs, setRemovedDocs] = useState<string[]>([]);
    const [newTradeInPhotos, setNewTradeInPhotos] = useState<FileWithPreview[]>([]);
    const [removedTradeInPhotos, setRemovedTradeInPhotos] = useState<string[]>([]);
    const docInputRef = useRef<HTMLInputElement>(null);
    const tradeInInputRef = useRef<HTMLInputElement>(null);
    
    useEffect(() => {
        if (isOpen && allCars.length === 0) {
            setIsLoadingCars(true);
            fetchAvailableCars().then(setAllCars).catch(console.error).finally(() => setIsLoadingCars(false));
        }
    }, [isOpen, allCars.length]);

    useEffect(() => {
        if (client) {
            const newFormData = produce(client, (draft: WritableDraft<Client>) => {
                if (draft.bot_data?.interested_vehicles && typeof draft.bot_data.interested_vehicles === 'string') {
                    try { draft.bot_data.interested_vehicles = JSON.parse(draft.bot_data.interested_vehicles); } catch (e) { draft.bot_data.interested_vehicles = []; }
                }
            });
            setFormData(newFormData);
        }
        
        if (!isEditing) {
            setNewDocs([]); setRemovedDocs([]);
            setNewTradeInPhotos([]); setRemovedTradeInPhotos([]);
        }
    }, [client, isEditing, isOpen]);

    useEffect(() => {
        return () => {
            newDocs.forEach(file => URL.revokeObjectURL(file.preview));
            newTradeInPhotos.forEach(file => URL.revokeObjectURL(file.preview));
        };
    }, [newDocs, newTradeInPhotos]);

    const handleDeepChange = (path: string, value: any) => {
        setFormData(produce((draft: any) => {
            const keys = path.split('.');
            let current = draft;
            for (let i = 0; i < keys.length - 1; i++) {
                current[keys[i]] = current[keys[i]] || {};
                current = current[keys[i]];
            }
            current[keys[keys.length - 1]] = value;
        }));
    };

    const handleStatusChange = (value: string) => {
        setFormData(produce((draft: WritableDraft<Partial<Client>>) => {
            draft.state = value;
            if (!draft.bot_data) draft.bot_data = {};
            draft.bot_data.state = value;
        }));
    };
    
    const handleCurrencyChange = (e: React.ChangeEvent<HTMLInputElement>, path: string) => {
        const value = e.target.value;
        const digitsOnly = value.replace(/\D/g, '');
        if (digitsOnly === '') {
            handleDeepChange(path, '');
            return;
        }
        const numberValue = Number(digitsOnly) / 100;
        const formattedValue = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2 }).format(numberValue);
        handleDeepChange(path, formattedValue);
    };

    const handleYearChange = (e: React.ChangeEvent<HTMLInputElement>, path: string) => {
        const value = e.target.value.replace(/\D/g, '').slice(0, 4);
        handleDeepChange(path, value);
    };

    const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>, type: 'documents' | 'tradeInPhotos') => {
        if (!e.target.files) return;
        const files = Array.from(e.target.files).map(file => ({ file: file, preview: URL.createObjectURL(file) }));
        if (type === 'documents') setNewDocs(prev => [...prev, ...files]);
        if (type === 'tradeInPhotos') setNewTradeInPhotos(prev => [...prev, ...files]);
    };

    const removeNewFile = (previewUrl: string, type: 'documents' | 'tradeInPhotos') => {
        URL.revokeObjectURL(previewUrl);
        if (type === 'documents') setNewDocs(prev => prev.filter(f => f.preview !== previewUrl));
        if (type === 'tradeInPhotos') setNewTradeInPhotos(prev => prev.filter(f => f.preview !== previewUrl));
    };

    const removeExistingFile = (filePath: string, type: 'documents' | 'tradeInPhotos') => {
        if (type === 'documents') setRemovedDocs(prev => [...new Set([...prev, filePath])]);
        if (type === 'tradeInPhotos') setRemovedTradeInPhotos(prev => [...new Set([...prev, filePath])]);
    };

    const handleSave = async () => {
        if (!client?.chat_id) return;
        try {
            const newDocUrls = await Promise.all(
                newDocs.map(f => uploadClientFile({ chatId: client.chat_id, file: f.file, bucketName: 'client-documents', filePathPrefix: 'documents' }))
            );
            const newTradeInUrls = await Promise.all(
                newTradeInPhotos.map(f => uploadClientFile({ chatId: client.chat_id, file: f.file, bucketName: 'trade-in-cars', filePathPrefix: 'trade-in' }))
            );

            await Promise.all([
                ...removedDocs.map(docUrl => deleteClientFile({ fileUrl: docUrl, bucketName: 'client-documents' })),
                ...removedTradeInPhotos.map(photoUrl => deleteClientFile({ fileUrl: photoUrl, bucketName: 'trade-in-cars' }))
            ]);

            const finalPayload = produce(formData, (draft: WritableDraft<Partial<Client>>) => {
                const currentDocs = (draft.documents || []).filter((doc: string) => !removedDocs.includes(doc));
                draft.documents = [...currentDocs, ...newDocUrls];

                if (draft.bot_data) {
                    draft.bot_data.documents = draft.documents; 
                    if (draft.bot_data.trade_in_car) {
                        const currentPhotos = (draft.bot_data.trade_in_car.photos || []).filter((p: string) => !removedTradeInPhotos.includes(p));
                        draft.bot_data.trade_in_car.photos = [...currentPhotos, ...newTradeInUrls];
                    }
                }
                
                if (draft.bot_data?.financing_details?.entry) draft.bot_data.financing_details.entry = parseCurrency(draft.bot_data.financing_details.entry);
                if (draft.bot_data?.trade_in_car?.value) draft.bot_data.trade_in_car.value = parseCurrency(draft.bot_data.trade_in_car.value);
                
                // CORREÇÃO: Usar 'as any' para contornar a limitação de tipo do Immer com Partial
                if ((draft as any).interested_vehicles) {
                    (draft as any).interested_vehicles = JSON.stringify((draft as any).interested_vehicles);
                }

                if(draft.bot_data) {
                  draft.bot_data.history = [...(draft.bot_data?.history || []), { timestamp: new Date().toLocaleString("pt-BR"), updated_data: { changes: "Dados atualizados via CRM" } }];
                }
            });
            
            await updateMutation.mutateAsync({ chatId: client.chat_id, updatedData: finalPayload });
            setIsEditing(false);

        } catch (error: any) {
            toast({
                title: "Falha ao Salvar",
                description: error.message || "Ocorreu um erro inesperado.",
                variant: "destructive"
            });
        }
    };
    
    const interestedVehicleIds = useMemo(() => new Set((formData.bot_data?.interested_vehicles || []).map((v: Car) => v.id)), [formData.bot_data?.interested_vehicles]);
    
    const vehicleSearchResults = useMemo(() => {
        const availableCars = allCars.filter(car => !interestedVehicleIds.has(car.id));
        if (!vehicleSearch) return availableCars;
        return availableCars.filter(car => car.nome.toLowerCase().includes(vehicleSearch.toLowerCase()));
    }, [vehicleSearch, allCars, interestedVehicleIds]);

    const addInterestVehicle = (car: Car) => {
        const currentVehicles = formData.bot_data?.interested_vehicles || [];
        handleDeepChange('bot_data.interested_vehicles', [...currentVehicles, car]);
        setVehicleSearch('');
    };

    const removeInterestVehicle = (carId: string) => {
        const currentVehicles = formData.bot_data?.interested_vehicles || [];
        handleDeepChange('bot_data.interested_vehicles', currentVehicles.filter((v: Car) => v.id !== carId));
    };
    
    const dealType = formData.bot_data?.deal_type || formData.deal_type;
    const hasFinancing = dealType === 'financiamento' || dealType === 'financiamento_com_troca';
    const hasTradeIn = dealType === 'troca' || dealType === 'financiamento_com_troca';

    const calculations = useMemo(() => {
        const botData = formData.bot_data || {};
        const interestedVehicles: Car[] = botData.interested_vehicles || [];
        
        const entryValue = hasFinancing ? parseCurrency(botData.financing_details?.entry) : 0;
        const tradeInValue = hasTradeIn ? parseCurrency(botData.trade_in_car?.value) : 0;

        const financingAmount = (car: Car) => {
            const carPrice = parseCurrency(car.preco);
            return Math.max(0, carPrice - entryValue - tradeInValue);
        };

        const totalCarPrice = interestedVehicles.reduce((sum: number, car: Car) => sum + parseCurrency(car.preco), 0);
        const tradeDifference = totalCarPrice - tradeInValue;

        return { financingAmount, tradeDifference };
    }, [formData, hasFinancing, hasTradeIn]);

    if (!client || !formData.chat_id) return null;

    const botData = formData.bot_data || {};
    const installmentOptions = [12, 24, 36, 48, 60];
    const visibleDocuments = (formData.documents || []).filter((doc: string) => !removedDocs.includes(doc));
    const tradeInPhotos = (botData.trade_in_car?.photos || []).filter((p: string) => !removedTradeInPhotos.includes(p));

    return (
        <Dialog open={isOpen} onOpenChange={onOpenChange}>
            <DialogContent className="w-full max-w-[95vw] md:max-w-4xl max-h-[95vh] p-0 flex flex-col">
                <DialogHeader className="px-4 pt-4 md:px-6 md:pt-6">
                    <div className="flex justify-between items-center">
                        <DialogTitle className="text-lg md:text-xl">{formData.name || "Detalhes do Cliente"}</DialogTitle>
                        <div className="flex items-center gap-2">
                            {isEditing ? (
                                <>
                                    <Button size="sm" onClick={handleSave} disabled={updateMutation.isPending} className="bg-amber-500 hover:bg-amber-600 text-white">
                                        {updateMutation.isPending ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Salvando...</> : <><Save className="h-4 w-4 mr-2" /> Salvar</>}
                                    </Button>
                                    <Button size="sm" variant="outline" onClick={() => setIsEditing(false)} disabled={updateMutation.isPending}>
                                        <XCircle className="h-4 w-4 mr-2" /> Cancelar
                                    </Button>
                                </>
                            ) : (
                                <Button size="sm" variant="outline" onClick={() => setIsEditing(true)}>
                                    <Edit className="h-4 w-4 mr-2" /> Editar
                                </Button>
                            )}
                        </div>
                    </div>
                </DialogHeader>
                <ScrollArea className="flex-1 overflow-y-auto">
                    <div className="p-4 md:p-6 space-y-6">
                       {/* O conteúdo completo do seu Modal de Detalhes iria aqui */}
                    </div>
                </ScrollArea>
            </DialogContent>
        </Dialog>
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

    const updateDetailsMutation = useMutation<Client, Error, { chatId: string; updatedData: Partial<Client> }>({
        mutationFn: updateClientDetails,
        onSuccess: async (_, variables) => {
            toast({ title: "Sucesso!", description: "Dados do cliente atualizados." });
            await queryClient.invalidateQueries({ queryKey: ['clients'] });
            const updatedClients = queryClient.getQueryData<Client[]>(['clients']);
            if (updatedClients) {
                const newlyUpdatedClient = updatedClients.find((c: Client) => c.chat_id === variables.chatId);
                if (newlyUpdatedClient) {
                    setDetailedClient(newlyUpdatedClient);
                }
            }
        },
        onError: (err: Error) => toast({ title: "Erro ao Salvar", description: err.message, variant: "destructive" }),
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
            {detailedClient && (<ClientDetailDialog client={detailedClient} isOpen={!!detailedClient} onOpenChange={(isOpen) => !isOpen && setDetailedClient(null)} updateMutation={updateDetailsMutation}/>)}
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