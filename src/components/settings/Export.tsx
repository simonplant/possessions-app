import { Download } from 'lucide-react';
import { Button } from '@/components/ui/button';

/** Downloads of the whole inventory. */
export function Export() {
  return (
    <div className="flex flex-wrap gap-2">
      {(['json', 'csv'] as const).map((format) => (
        <Button key={format} asChild variant="outline" className="h-11">
          <a href={`/api/export?format=${format}`} download>
            <Download aria-hidden="true" />
            Download {format.toUpperCase()}
          </a>
        </Button>
      ))}
    </div>
  );
}
