import { supabase } from '@/supabaseClient';
import { Car, Client } from '@/types';

// Tipos específicos para payloads de funções, podem ser movidos para types.ts se preferir
export interface ClientPayload {
    name: string;
    phone: string;
    cpf: string;
    job: string;
    state: string;
    interested_vehicles: { id: string; nome: string }[];
    trade_in_car?: { model: string; year: string; value: string };
    financing_details?: { entry: string; parcels: string };
    visit_details?: { day: string; time: string };
    deal_type: string;
    payment_method?: string;
    bot_data: any;
}

export interface Files {
    documents: File[];
    trade_in_photos: File[];
}


// --- Funções da API para Carros ---

export const fetchAvailableCars = async (): Promise<Car[]> => {
    const { data, error } = await supabase.from('cars').select('*');
    if (error) {
        console.error('Erro ao buscar veículos:', error);
        throw new Error('Falha ao buscar veículos disponíveis.');
    }
    return data || [];
};

export const addVehicle = async (
    vehicleData: { name: string; year: string; price: string; description: string; },
    images: File[],
    lojaId: string
): Promise<Car> => {
    try {
        const carId = crypto.randomUUID(); // SUBSTITUÍDO
        const imageUrls: string[] = [];

        for (const file of images) {
            const filePath = `${lojaId}/${carId}/${crypto.randomUUID()}-${file.name}`; // SUBSTITUÍDO
            const { error: uploadError } = await supabase.storage.from('car-images').upload(filePath, file);
            if (uploadError) throw new Error(`Falha ao fazer upload da imagem: ${uploadError.message}`);

            const { data: publicURLData } = supabase.storage.from('car-images').getPublicUrl(filePath);
            imageUrls.push(publicURLData.publicUrl);
        }

        const { data, error: dbError } = await supabase
            .from('cars')
            .insert({
                id: carId,
                loja_id: lojaId,
                nome: vehicleData.name,
                ano: Number(vehicleData.year),
                preco: parseFloat(vehicleData.price.replace(/[^0-9,-]+/g,"").replace(",", ".")),
                descricao: vehicleData.description,
                imagens: imageUrls
            })
            .select()
            .single();

        if (dbError) throw new Error(`Falha ao cadastrar o veículo: ${dbError.message}`);
        return data;

    } catch (e: any) {
        console.error('Erro no fluxo de adição do veículo:', e);
        throw e;
    }
};

export const updateVehicle = async ({ carId, updatedData, newImages }: { carId: string; updatedData: Partial<Car>; newImages: File[] }): Promise<Car> => {
    // Implementação da sua função de update...
    return {} as Car; // Retorno de exemplo
};

export const deleteVehicle = async (vehicleId: string): Promise<string> => {
    // Implementação da sua função de delete...
    return vehicleId;
};

// --- Funções da API para Clientes ---

export const fetchClients = async (): Promise<Client[]> => {
    const { data, error } = await supabase.from('clients').select('*');
    if (error) throw new Error(`Falha ao buscar clientes: ${error.message}`);
    return data || [];
};

export const updateClientDetails = async ({ chatId, updatedData }: { chatId: string, updatedData: Partial<Client> }) => {
    const { data, error } = await supabase
        .from('clients')
        .update(updatedData)
        .eq('chat_id', chatId)
        .select()
        .single();

    if (error) throw new Error(`Falha ao atualizar detalhes do cliente: ${error.message}`);
    return data;
};

export const updateClientStatus = async ({ chatId, newState }: { chatId: string, newState: string }) => {
    const { data: clientData, error: fetchError } = await supabase.from('clients').select('bot_data').eq('chat_id', chatId).single();
    if (fetchError) throw new Error('Cliente não encontrado para atualização de status.');

    const newBotData = clientData.bot_data || {};
    newBotData.state = newState;
    newBotData.history = [...(newBotData.history || []), { timestamp: new Date().toLocaleString("pt-BR"), updated_data: { state: `Movido para ${newState} via CRM` } }];

    const { data, error } = await supabase.from('clients').update({ state: newState, bot_data: newBotData }).eq('chat_id', chatId).select().single();
    if (error) throw new Error('Falha ao atualizar status do cliente.');

    return data;
};

export const deleteClient = async (chatId: string): Promise<string> => {
    const { error } = await supabase.from('clients').delete().eq('chat_id', chatId);
    if (error) throw new Error(`Falha ao deletar cliente: ${error.message}`);
    return chatId;
};


export const uploadClientFile = async ({ chatId, file, bucketName, filePathPrefix }: { chatId: string, file: File, bucketName: string, filePathPrefix: string }): Promise<string> => {
    try {
        const filePath = `${chatId}/${filePathPrefix}/${crypto.randomUUID()}-${file.name}`; // SUBSTITUÍDO
        const { error: uploadError } = await supabase.storage.from(bucketName).upload(filePath, file);
        if (uploadError) throw new Error(`Falha no upload para ${bucketName}: ${uploadError.message}`);
        
        const { data } = supabase.storage.from(bucketName).getPublicUrl(filePath);
        return data.publicUrl;
    } catch (e: any) {
        console.error('Erro no upload de arquivo do cliente:', e);
        throw e;
    }
}

export const deleteClientFile = async ({ fileUrl, bucketName }: { fileUrl: string, bucketName: string }): Promise<string> => {
    try {
        const filePath = fileUrl.split(`/${bucketName}/`)[1];
        if (!filePath) throw new Error("URL de arquivo inválida.");
        
        const { error: storageError } = await supabase.storage.from(bucketName).remove([filePath]);
        if (storageError) throw new Error(`Falha ao remover arquivo do Storage: ${storageError.message}`);
        
        return fileUrl;
    } catch (e: any) {
        console.error('Erro ao deletar arquivo do cliente:', e);
        throw e;
    }
}