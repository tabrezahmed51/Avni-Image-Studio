import type { AIProvider, AIFeature } from '../types/aiIntegration.types';
import { FEATURE_LABELS } from '../services/providerRegistry';
import { useProviderModels } from '../hooks/useProviderModels';

const GENERATIVE_FEATURES: AIFeature[] = ['text_to_image', 'image_edit', 'image_to_image', 'chat', 'prompt_enhance', 'inspire'];

interface ProviderModelSelectorProps {
  provider: AIProvider;
  onSelect: (feature: AIFeature, modelId: string) => void;
}

function FeatureModelRow({ provider, feature, onSelect }: { provider: AIProvider; feature: AIFeature; onSelect: (f: AIFeature, m: string) => void }) {
  const { models, preferredModel, defaultModel } = useProviderModels(provider, feature);
  const currentModel = preferredModel ?? defaultModel?.id ?? '';

  return (
    <div className="flex items-center justify-between gap-3">
      <div className="shrink-0 w-32">
        <span className="text-[11px] font-medium text-muted-foreground block truncate">{FEATURE_LABELS[feature]}</span>
        <span className="text-[9px] text-muted-foreground/60">{models.length} model{models.length === 1 ? '' : 's'}</span>
      </div>
      {models.length > 0 ? (
        <select
          value={currentModel}
          onChange={(e) => onSelect(feature, e.target.value)}
          className="flex-1 min-w-0 bg-secondary/50 border border-border/60 rounded-lg px-2 py-1.5 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary/50"
        >
          {models.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}{m.price ? ` — ${m.price}` : ''}{m.isDefault ? ' (default)' : ''}
            </option>
          ))}
        </select>
      ) : (
        <input
          type="text"
          value={preferredModel ?? ''}
          onChange={(e) => onSelect(feature, e.target.value)}
          placeholder={`Custom ${FEATURE_LABELS[feature]} model ID…`}
          className="flex-1 min-w-0 bg-secondary/30 border border-border/40 rounded-lg px-2.5 py-1.5 text-xs text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-primary/50"
        />
      )}
    </div>
  );
}

export default function ProviderModelSelector({ provider, onSelect }: ProviderModelSelectorProps) {
  const { models } = useProviderModels(provider);

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Default Models by Feature</p>
        <span className="text-[10px] text-primary/80 font-mono">{models.length} available (uncapped)</span>
      </div>
      <div className="space-y-2">
        {GENERATIVE_FEATURES.map(f => (
          <FeatureModelRow key={f} provider={provider} feature={f} onSelect={onSelect} />
        ))}
      </div>
    </div>
  );
}
