import {
  AfterViewInit,
  Component,
  ElementRef,
  HostListener,
  OnDestroy,
  QueryList,
  ViewChild,
  ViewChildren,
} from '@angular/core';
import * as pdfjsLib from 'pdfjs-dist';
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist/types/src/display/api';

@Component({
  selector: 'app-public-pdf-viewer',
  templateUrl: './public-pdf-viewer.component.html',
  styleUrls: ['./public-pdf-viewer.component.scss'],
})
export class PublicPdfViewerComponent implements AfterViewInit, OnDestroy {
  @ViewChild('scrollContainer') scrollContainer?: ElementRef<HTMLDivElement>;
  @ViewChildren('pageWrapper') pageWrappers?: QueryList<ElementRef<HTMLDivElement>>;

  readonly pdfUrl = 'assets/pdf/SMART_BUSINESS_MANAGEMENT.pdf';
  readonly downloadFilename = 'SMART_BUSINESS_MANAGEMENT.pdf';
  readonly documentTitle = 'Smart Business Management — Product Brochure';

  readonly minZoom = 0.5;
  readonly maxZoom = 2.5;
  readonly zoomStep = 0.15;

  zoom = 1.0;
  currentPage = 1;
  totalPages = 0;
  pages: number[] = [];

  isLoading = true;
  isRendering = false;
  errorMessage: string | null = null;

  private pdfDoc: PDFDocumentProxy | null = null;
  private activeRenderTasks: RenderTask[] = [];
  private renderGeneration = 0;
  private observer: IntersectionObserver | null = null;
  private resizeTimer: any = null;

  constructor() {
    (pdfjsLib as any).GlobalWorkerOptions.workerSrc = 'assets/pdfjs/pdf.worker.min.js';
  }

  ngAfterViewInit(): void {
    this.loadPdf();
  }

  ngOnDestroy(): void {
    this.cancelActiveRenders();
    this.observer?.disconnect();
    if (this.resizeTimer) {
      clearTimeout(this.resizeTimer);
    }
    this.pdfDoc?.destroy();
  }

  @HostListener('window:resize')
  onWindowResize(): void {
    if (!this.pdfDoc) return;
    if (this.resizeTimer) {
      clearTimeout(this.resizeTimer);
    }
    this.resizeTimer = setTimeout(() => {
      this.renderAllPages();
    }, 200);
  }

  get zoomPercentage(): number {
    return Math.round(this.zoom * 100);
  }

  async loadPdf(): Promise<void> {
    this.isLoading = true;
    this.errorMessage = null;
    this.cancelActiveRenders();

    try {
      const loadingTask = pdfjsLib.getDocument({
        url: this.pdfUrl,
        cMapPacked: true,
      });
      this.pdfDoc = await loadingTask.promise;
      this.totalPages = this.pdfDoc.numPages;
      this.pages = Array.from({ length: this.totalPages }, (_, i) => i + 1);
      this.currentPage = 1;
      this.isLoading = false;

      // Wait one tick for *ngFor page wrappers to mount
      setTimeout(() => {
        this.setupIntersectionObserver();
        this.renderAllPages();
      }, 0);
    } catch (err: any) {
      console.error('Failed to load PDF:', err);
      this.isLoading = false;
      this.errorMessage =
        'Unable to load the PDF document. Please check your connection or try downloading the file directly.';
    }
  }

  private cancelActiveRenders(): void {
    this.renderGeneration++;
    for (const task of this.activeRenderTasks) {
      try {
        task.cancel();
      } catch {
        // Ignore already-completed tasks
      }
    }
    this.activeRenderTasks = [];
  }

  private setupIntersectionObserver(): void {
    this.observer?.disconnect();
    const root = this.scrollContainer?.nativeElement;
    if (!root || !this.pageWrappers) return;

    this.observer = new IntersectionObserver(
      (entries) => {
        let bestPage = this.currentPage;
        let bestRatio = 0;
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio > bestRatio) {
            const pageAttr = entry.target.getAttribute('data-page');
            if (pageAttr) {
              bestRatio = entry.intersectionRatio;
              bestPage = Number(pageAttr);
            }
          }
        }
        if (bestRatio > 0) {
          this.currentPage = bestPage;
        }
      },
      {
        root,
        threshold: [0.25, 0.5, 0.75],
      }
    );

    this.pageWrappers.forEach((wrapper) => {
      this.observer?.observe(wrapper.nativeElement);
    });
  }

  private computeBaseScale(pageWidth: number): number {
    const containerWidth = this.scrollContainer?.nativeElement?.clientWidth || window.innerWidth;
    const horizontalPadding = window.innerWidth < 640 ? 24 : 56;
    const availableWidth = Math.max(280, Math.min(900, containerWidth - horizontalPadding));
    return availableWidth / pageWidth;
  }

  async renderAllPages(): Promise<void> {
    if (!this.pdfDoc || !this.pageWrappers) return;

    this.cancelActiveRenders();
    const generation = this.renderGeneration;
    this.isRendering = true;

    const wrappers = this.pageWrappers.toArray();
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);

    try {
      for (let i = 0; i < wrappers.length; i++) {
        if (generation !== this.renderGeneration) return;

        const pageNumber = i + 1;
        const wrapperEl = wrappers[i].nativeElement;
        const canvas = wrapperEl.querySelector('canvas') as HTMLCanvasElement | null;
        const textLayerDiv = wrapperEl.querySelector('.textLayer') as HTMLDivElement | null;
        if (!canvas || !textLayerDiv) continue;

        const page = await this.pdfDoc.getPage(pageNumber);
        if (generation !== this.renderGeneration) return;

        const unscaledViewport = page.getViewport({ scale: 1 });
        const baseScale = this.computeBaseScale(unscaledViewport.width);
        const cssScale = baseScale * this.zoom;
        const viewport = page.getViewport({ scale: cssScale });

        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        wrapperEl.style.width = `${Math.floor(viewport.width)}px`;
        wrapperEl.style.height = `${Math.floor(viewport.height)}px`;

        const ctx = canvas.getContext('2d');
        if (!ctx) continue;

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        const renderTask = page.render({
          canvasContext: ctx,
          viewport,
        });
        this.activeRenderTasks.push(renderTask);

        await renderTask.promise;
        if (generation !== this.renderGeneration) return;

        // Render selectable text layer aligned with canvas
        textLayerDiv.innerHTML = '';
        textLayerDiv.style.width = `${Math.floor(viewport.width)}px`;
        textLayerDiv.style.height = `${Math.floor(viewport.height)}px`;
        textLayerDiv.style.setProperty('--scale-factor', `${cssScale}`);

        const textContent = await page.getTextContent();
        if (generation !== this.renderGeneration) return;

        await (pdfjsLib as any).renderTextLayer({
          textContentSource: textContent,
          container: textLayerDiv,
          viewport,
          textDivs: [],
        }).promise;
      }
    } catch (err: any) {
      if (err?.name !== 'RenderingCancelledException') {
        console.error('Error rendering PDF page:', err);
      }
    } finally {
      if (generation === this.renderGeneration) {
        this.isRendering = false;
      }
    }
  }

  zoomIn(): void {
    const next = Math.min(this.maxZoom, Number((this.zoom + this.zoomStep).toFixed(2)));
    if (next !== this.zoom) {
      this.zoom = next;
      this.renderAllPages();
    }
  }

  zoomOut(): void {
    const next = Math.max(this.minZoom, Number((this.zoom - this.zoomStep).toFixed(2)));
    if (next !== this.zoom) {
      this.zoom = next;
      this.renderAllPages();
    }
  }

  resetZoom(): void {
    if (this.zoom !== 1.0) {
      this.zoom = 1.0;
      this.renderAllPages();
    }
  }

  previousPage(): void {
    if (this.currentPage > 1) {
      this.goToPage(this.currentPage - 1);
    }
  }

  nextPage(): void {
    if (this.currentPage < this.totalPages) {
      this.goToPage(this.currentPage + 1);
    }
  }

  onPageInputChange(value: string): void {
    const parsed = parseInt(value, 10);
    if (!isNaN(parsed) && parsed >= 1 && parsed <= this.totalPages) {
      this.goToPage(parsed);
    }
  }

  goToPage(pageNumber: number): void {
    if (pageNumber < 1 || pageNumber > this.totalPages) return;
    this.currentPage = pageNumber;
    const target = this.pageWrappers?.find(
      (w) => Number(w.nativeElement.getAttribute('data-page')) === pageNumber
    );
    target?.nativeElement.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  downloadPdf(): void {
    const link = document.createElement('a');
    link.href = this.pdfUrl;
    link.download = this.downloadFilename;
    link.target = '_blank';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }
}
