import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { Copy, Check, Trash2, Download } from 'lucide-react';
import { apiKeysApi } from '../services/api';
import type { CreatedApiKey } from '../types';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Card, CardContent, CardHeader } from '../components/ui/Card';
import { Label } from '../components/ui/label';

const fmt = (iso: string) =>
  new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });
const fmtDateTime = (iso: string) =>
  new Date(iso).toLocaleString('es-ES', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

export default function ApiKeysPage() {
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [created, setCreated] = useState<CreatedApiKey | null>(null);
  const [copied, setCopied] = useState(false);
  const [mcpCopied, setMcpCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [docsCopied, setDocsCopied] = useState(false);
  const [docsError, setDocsError] = useState<string | null>(null);

  const { data: keys, isLoading } = useQuery({ queryKey: ['api-keys'], queryFn: apiKeysApi.list });

  const createMutation = useMutation({
    mutationFn: (n: string) => apiKeysApi.create(n),
    onSuccess: (k) => {
      setCreated(k);
      setCopied(false);
      setMcpCopied(false);
      setName('');
      setError(null);
      queryClient.invalidateQueries({ queryKey: ['api-keys'] });
    },
    onError: (err) => {
      setError(isAxiosError(err) && err.response?.status === 400 ? 'Nombre no válido (1-60 caracteres)' : 'No se pudo crear la clave');
    },
  });

  const revokeMutation = useMutation({
    mutationFn: (id: string) => apiKeysApi.revoke(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['api-keys'] }),
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || createMutation.isPending) return;
    createMutation.mutate(name.trim());
  };

  const handleCopy = async () => {
    if (!created) return;
    try {
      await navigator.clipboard.writeText(created.key);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard unavailable: the key stays selectable */
    }
  };

  const handleCopyMcp = async () => {
    if (!created) return;
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/mcp/${created.key}`);
      setMcpCopied(true);
      setTimeout(() => setMcpCopied(false), 2000);
    } catch {
      /* clipboard unavailable: the URL stays selectable */
    }
  };

  const handleDownloadDocs = async () => {
    try {
      const md = await apiKeysApi.getDocs();
      const url = URL.createObjectURL(new Blob([md], { type: 'text/markdown;charset=utf-8' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = 'langlearn-api.md';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setDocsError(null);
    } catch {
      setDocsError('No se pudo descargar la documentación');
    }
  };

  const handleCopyDocs = async () => {
    try {
      const md = await apiKeysApi.getDocs();
      await navigator.clipboard.writeText(md);
      setDocsCopied(true);
      setDocsError(null);
      setTimeout(() => setDocsCopied(false), 2000);
    } catch {
      setDocsError('No se pudo copiar la documentación');
    }
  };

  const handleRevoke = (id: string, keyName: string) => {
    if (window.confirm(`¿Revocar la clave "${keyName}"? El asistente que la use dejará de funcionar.`)) {
      if (created?.id === id) setCreated(null);
      revokeMutation.mutate(id);
    }
  };

  const baseUrl = `${window.location.origin}/api/v1/ext`;

  return (
    <div className="p-4 sm:p-6 max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="text-3xl font-bold">API para asistentes</h1>
        <p className="text-muted-foreground mt-1">
          Crea una clave y dásela a tu asistente para que pueda añadir palabras y estructuras a tus idiomas. La clave solo se muestra una vez.
        </p>
      </div>

      <Card>
        <CardContent className="pt-6">
          <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row sm:items-end gap-3">
            <div className="space-y-2 flex-1">
              <Label htmlFor="key-name">Nombre</Label>
              <Input
                id="key-name"
                placeholder="Instinct"
                maxLength={60}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <Button type="submit" disabled={!name.trim() || createMutation.isPending}>
              {createMutation.isPending ? 'Creando...' : 'Crear clave'}
            </Button>
          </form>
          {error && <p className="text-red-600 text-sm mt-3" role="alert">{error}</p>}
        </CardContent>
      </Card>

      {created && (
        <Card className="border-primary">
          <CardHeader>
            <h2 className="font-semibold">Clave «{created.name}» creada</h2>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-center gap-2">
              <code className="flex-1 font-mono text-sm bg-muted rounded-md px-3 py-2 break-all select-all">{created.key}</code>
              <Button type="button" variant="outline" onClick={handleCopy}>
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                {copied ? 'Copiada' : 'Copiar'}
              </Button>
            </div>
            <p className="text-sm text-muted-foreground">Guárdala ahora: no volverá a mostrarse.</p>
            <div className="space-y-2 pt-2">
              <Label>URL para ChatGPT (conector MCP)</Label>
              <div className="flex items-center gap-2">
                <code className="flex-1 font-mono text-sm bg-muted rounded-md px-3 py-2 break-all select-all">{`${window.location.origin}/mcp/${created.key}`}</code>
                <Button type="button" variant="outline" onClick={handleCopyMcp}>
                  {mcpCopied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  {mcpCopied ? 'Copiada' : 'Copiar'}
                </Button>
              </div>
              <p className="text-sm text-muted-foreground">
                Pégala como URL del servidor MCP en ChatGPT (Modo desarrollador), con autenticación «Sin autenticación». Contiene tu clave: no la compartas.
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <h2 className="font-semibold">Documentación para asistentes</h2>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <p>Descárgala y pégasela a tu asistente (Instinct, ChatGPT, Claude…) junto con tu clave.</p>
          <p>
            URL base: <code className="font-mono bg-muted rounded px-1.5 py-0.5">{baseUrl}</code>
          </p>
          <p>
            Conector MCP: <code className="font-mono bg-muted rounded px-1.5 py-0.5">/mcp/&lt;clave&gt;</code>
          </p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={handleDownloadDocs}>
              <Download className="w-4 h-4" />
              Descargar .md
            </Button>
            <Button type="button" variant="outline" onClick={handleCopyDocs}>
              {docsCopied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              {docsCopied ? 'Copiado' : 'Copiar'}
            </Button>
          </div>
          {docsError && <p className="text-red-600 text-sm" role="alert">{docsError}</p>}
        </CardContent>
      </Card>

      <div className="space-y-3">
        <h2 className="text-lg font-semibold">Tus claves</h2>
        {isLoading ? (
          <p className="text-muted-foreground text-sm">Cargando...</p>
        ) : !keys || keys.length === 0 ? (
          <p className="text-muted-foreground text-sm">Todavía no tienes ninguna clave.</p>
        ) : (
          keys.map((k) => (
            <Card key={k.id}>
              <CardContent className="py-4 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="font-medium truncate">{k.name}</p>
                  <p className="text-sm text-muted-foreground">
                    <span className="font-mono">{k.prefix}…</span> · Creada el {fmt(k.createdAt)} · Último uso:{' '}
                    {k.lastUsedAt ? fmtDateTime(k.lastUsedAt) : 'Nunca'}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleRevoke(k.id, k.name)}
                  disabled={revokeMutation.isPending}
                >
                  <Trash2 className="w-4 h-4" />
                  Revocar
                </Button>
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
