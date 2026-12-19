package fr.cuisinemagique.app;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "AILocal")
public class AILocalPlugin extends Plugin {
    private static final String MODEL_MINICPM = "minicpm-v-4.7-1b";
    private static final String MODEL_GEMMA = "gemma-4-e4b";

    private boolean supportedModel(String modelId) {
        return MODEL_MINICPM.equals(modelId) || MODEL_GEMMA.equals(modelId);
    }

    private boolean rejectUnsupported(PluginCall call) {
        String modelId = call.getString("modelId", "");
        if (!supportedModel(modelId)) {
            call.reject("Modèle IA non pris en charge : " + modelId);
            return true;
        }
        return false;
    }

    @PluginMethod
    public void isAvailable(PluginCall call) {
        JSObject result = new JSObject();
        result.put("available", false);
        result.put("reason", "Moteur IA local non compilé dans cette version.");
        call.resolve(result);
    }

    @PluginMethod
    public void listModels(PluginCall call) {
        JSArray result = new JSArray();

        JSObject minicpm = new JSObject();
        minicpm.put("id", MODEL_MINICPM);
        minicpm.put("name", "MiniCPM-V 4.7 1B");
        minicpm.put("installed", false);
        minicpm.put("available", false);
        result.put(minicpm);

        JSObject gemma = new JSObject();
        gemma.put("id", MODEL_GEMMA);
        gemma.put("name", "Gemma 4 E4B");
        gemma.put("installed", false);
        gemma.put("available", false);
        result.put(gemma);

        call.resolve(new JSObject().put("models", result));
    }

    @PluginMethod
    public void downloadModel(PluginCall call) {
        if (rejectUnsupported(call)) return;
        call.reject("Le téléchargement de modèles locaux n'est pas encore implémenté.");
    }

    @PluginMethod
    public void activateModel(PluginCall call) {
        if (rejectUnsupported(call)) return;
        call.reject("Aucun moteur IA local n'est disponible.");
    }

    @PluginMethod
    public void unloadModel(PluginCall call) {
        if (rejectUnsupported(call)) return;
        call.resolve(new JSObject().put("unloaded", true));
    }

    @PluginMethod
    public void uninstallModel(PluginCall call) {
        if (rejectUnsupported(call)) return;
        call.resolve(new JSObject().put("uninstalled", false));
    }

    @PluginMethod
    public void infer(PluginCall call) {
        if (rejectUnsupported(call)) return;
        call.reject("Le moteur IA local n'est pas disponible.");
    }
}
