// Save Manager - Handles character progression and stats
const SAVE_KEY = 'arcadeverse_save';
import { supabase } from './supabaseClient';


// Initialize default save data
const defaultSaveData = {
    characterName: 'Fighter',
    stats: {
        defend: 0,  // High score in Defend! game
        attack: 0,  // High score in Attack! game
        strike: 0,  // High score in Strike! game

        // Arena Stats
        arenaWins: 0,
        arenaLosses: 0,
        arenaRank: 1, // Bronze, Silver, Gold, etc. mapped to number
    },
    lastPlayed: null,
    totalGamesPlayed: 0
};

// Load save data from localStorage
export function loadSaveData() {
    try {
        const savedData = localStorage.getItem(SAVE_KEY);
        if (savedData) {
            return { ...defaultSaveData, ...JSON.parse(savedData) };
        }
    } catch (error) {
        console.error('Error loading save data:', error);
    }
    return { ...defaultSaveData };
}

// Save data to localStorage
// Save data to localStorage and Sync to Supabase
export async function saveSaveData(data) {
    try {
        data.lastPlayed = new Date().toISOString();
        localStorage.setItem(SAVE_KEY, JSON.stringify(data));

        // Sync to Cloud if logged in
        if (supabase) {
            const { data: { user } } = await supabase.auth.getUser();
            if (user) {
                const { error } = await supabase
                    .from('profiles')
                    .upsert({
                        id: user.id,
                        username: data.characterName, // Sync name too
                        stats: data.stats,
                        updated_at: new Date()
                    });

                if (error) console.error('Supabase sync error:', error);
            }
        }

        return true;
    } catch (error) {
        console.error('Error saving data:', error);
        return false;
    }
}


// Update a specific stat
export function updateStat(statName, value) {
    const saveData = loadSaveData();

    // Only update if it's a new high score
    if (value > (saveData.stats[statName] || 0)) {
        saveData.stats[statName] = value;
        saveData.totalGamesPlayed++;
        saveSaveData(saveData);
        return true; // New high score!
    }

    saveData.totalGamesPlayed++;
    saveSaveData(saveData);
    return false; // Not a high score
}

// Get current stats
export function getStats() {
    const saveData = loadSaveData();
    return saveData.stats;
}

// Reset save data
export function resetSaveData() {
    localStorage.removeItem(SAVE_KEY);
    return { ...defaultSaveData };
}

// Calculate total power level (sum of all stats)
export function getTotalPower() {
    const stats = getStats();
    return Object.values(stats).reduce((total, value) => total + value, 0);
}

// Sync Data (Download from Cloud)
export async function syncSaveData() {
    try {
        if (!supabase) return null; // Offline/No Config

        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return null; // Not logged in

        // Get Cloud Data
        const { data: cloudEntry, error } = await supabase
            .from('profiles')
            .select('*')
            .eq('id', user.id)
            .single();

        if (error && error.code !== 'PGRST116') { // Ignore 'Not found' error
            console.error('Error fetching cloud save:', error);
            return null;
        }

        if (!cloudEntry) return null; // No cloud save yet

        const localData = loadSaveData();

        function getPower(stats) {
            return Object.values(stats || {}).reduce((a, b) => a + b, 0);
        }

        const localPower = getPower(localData.stats);
        const cloudPower = getPower(cloudEntry.stats);

        if (cloudPower > localPower) {
            console.log('Cloud save is better. Overwriting local.');
            const newSave = {
                ...localData,
                characterName: cloudEntry.username || localData.characterName,
                stats: cloudEntry.stats || {},
                lastPlayed: cloudEntry.updated_at
            };
            localStorage.setItem(SAVE_KEY, JSON.stringify(newSave));
            return newSave;
        } else if (localPower > cloudPower) {
            console.log('Local save is better. Uploading to cloud.');
            saveSaveData(localData); // Re-upload local
        }

        return null; // No change needed
    } catch (e) {
        console.error("Sync failed", e);
        return null;
    }
}

