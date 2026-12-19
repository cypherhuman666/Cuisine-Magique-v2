(() => {
  const root = globalThis;
  const capacitor = root.Capacitor ?? (root.Capacitor = {});
  const plugins = capacitor.Plugins ?? (capacitor.Plugins = {});
  const nativeKey = Symbol.for('fr.cuisinemagique.ailocal.native');
  const nativeAtStartup = plugins.AILocal;

  if (nativeAtStartup) root[nativeKey] = nativeAtStartup;

  const models = [
    { id: 'minicpm-v-4.7-1b', name: 'MiniCPM-V 4.7 1B' },
    { id: 'gemma-4-e4b', name: 'Gemma 4 E4B' },
  ];

  const nativePlugin = () => {
    const registered = plugins.AILocal;
    if (registered && registered !== bridge) root[nativeKey] = registered;
    return root[nativeKey] ?? null;
  };

  const requireModel = (modelId) => {
    if (!models.some((model) => model.id === modelId)) {
      throw new Error(`Modèle IA non pris en charge : ${modelId}`);
    }
  };

  const invoke = (method, options = {}) => {
    const plugin = nativePlugin();
    if (typeof plugin?.[method] !== 'function') {
      throw new Error(`Le moteur IA natif est indisponible (méthode ${method}).`);
    }
    return plugin[method].call(plugin, options);
  };

  const bridge = Object.freeze({
    async isAvailable() {
      const plugin = nativePlugin();
      if (!plugin) return { available: false, reason: 'Moteur IA natif absent.' };
      return typeof plugin.isAvailable === 'function'
        ? plugin.isAvailable.call(plugin)
        : { available: true };
    },

    async listModels() {
      const plugin = nativePlugin();
      if (typeof plugin?.listModels === 'function') {
        const result = await plugin.listModels.call(plugin);
        return Array.isArray(result) ? result : (result?.models ?? result);
      }
      if (typeof plugin?.getModels === 'function') return plugin.getModels.call(plugin);
      return models.map((model) => ({ ...model, installed: false, available: false }));
    },

    async downloadModel({ modelId, ...options } = {}) {
      requireModel(modelId);
      return invoke('downloadModel', { modelId, ...options });
    },

    async activateModel({ modelId, ...options } = {}) {
      requireModel(modelId);
      return invoke('activateModel', { modelId, ...options });
    },

    async unloadModel({ modelId, ...options } = {}) {
      requireModel(modelId);
      return invoke('unloadModel', { modelId, ...options });
    },

    async uninstallModel({ modelId, ...options } = {}) {
      requireModel(modelId);
      return invoke('uninstallModel', { modelId, ...options });
    },

    async infer({ modelId, fallback, ...options } = {}) {
      requireModel(modelId);
      const plugin = nativePlugin();
      if (typeof plugin?.infer === 'function') {
        return plugin.infer.call(plugin, { modelId, ...options });
      }
      if (typeof fallback === 'function') return fallback({ modelId, ...options });
      throw new Error('Moteur IA natif absent et aucun fallback fourni.');
    },

    addListener(eventName, listener) {
      const plugin = nativePlugin();
      if (typeof plugin?.addListener !== 'function') {
        throw new Error('Le moteur IA natif est indisponible pour les événements.');
      }
      return plugin.addListener.call(plugin, eventName, listener);
    },
  });

  const descriptor = Object.getOwnPropertyDescriptor(plugins, 'AILocal');
  if (!descriptor || descriptor.configurable) {
    Object.defineProperty(plugins, 'AILocal', {
      configurable: true,
      enumerable: true,
      get: () => bridge,
      set: (plugin) => {
        if (plugin && plugin !== bridge) root[nativeKey] = plugin;
      },
    });
  } else if (descriptor.writable) {
    plugins.AILocal = bridge;
  }
})();
