import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { setLanguage } from '../texts/texts';
import { Bouch3ayb } from './bouch3ayb';
import { Model3d } from './model3d';

describe('Bouch3ayb on the page', () => {
  let page: ComponentFixture<Bouch3ayb>;
  const find = <T extends HTMLElement>(css: string) =>
    page.nativeElement.querySelector(css) as T | null;
  const click = async (css: string) => {
    find(css)!.click();
    await page.whenStable();
  };

  beforeEach(async () => {
    localStorage.clear();
    setLanguage('fr');
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    page = TestBed.createComponent(Bouch3ayb);
    await page.whenStable();
  });

  it('easy: shows only the icon at first, then a click opens the chat', async () => {
    expect(find('[role=dialog]')).toBeNull();
    await click('.b3');
    expect(find('[role=dialog]')!.textContent).toContain('Salam, moi c’est Bouch3ayb');
    expect(find('.b3')!.getAttribute('aria-expanded')).toBe('true');
  });

  it('easy: the close button closes the chat', async () => {
    await click('.b3');
    await click('.close');
    expect(find('[role=dialog]')).toBeNull();
  });

  it('medium: writing a question shows the answer from the API', async () => {
    await click('.b3');
    find<HTMLTextAreaElement>('textarea')!.value = 'Lma kaysil';
    find<HTMLFormElement>('form')!.requestSubmit();
    TestBed.inject(HttpTestingController)
      .expectOne('/api/chat')
      .flush({
        text: 'Khasskom plombier.',
        lang: 'da',
        topic: 'fuite',
        source: 'Fuite d’eau',
        suggestions: ['Bch7al?'],
        refused: false,
      });
    await vi.waitFor(() => expect(find('.log')!.textContent).toContain('Khasskom plombier.'));
    expect(find('.log')!.textContent).toContain('Source : Fuite d’eau');
    expect(find('.chips')!.textContent).toContain('Bch7al?');
    expect(find<HTMLTextAreaElement>('textarea')!.value).toBe('');
  });

  it('medium: Escape closes the chat, and the conversation is still there', async () => {
    await click('.b3');
    await click('.trades button');
    TestBed.inject(HttpTestingController).expectOne('/api/chat').flush({
      text: 'Appelez un plombier.',
      lang: 'fr',
      topic: 'fuite',
      source: null,
      suggestions: [],
      refused: false,
    });
    await vi.waitFor(() => expect(find('.log')!.textContent).toContain('Appelez un plombier.'));
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await page.whenStable();
    expect(find('[role=dialog]')).toBeNull();
    await click('.b3');
    expect(find('.log')!.textContent).toContain('Appelez un plombier.');
  });

  it('hard: an answer is shown as text, never run as HTML', async () => {
    await click('.b3');
    find<HTMLTextAreaElement>('textarea')!.value = '<img src=x onerror=alert(1)>';
    find<HTMLFormElement>('form')!.requestSubmit();
    TestBed.inject(HttpTestingController).expectOne('/api/chat').flush({
      text: '<b>non</b>',
      lang: 'fr',
      topic: null,
      source: null,
      suggestions: [],
      refused: true,
    });
    await vi.waitFor(() => expect(find('.log')!.textContent).toContain('<b>non</b>'));
    expect(find('.log img')).toBeNull();
    expect(find('.log b')).toBeNull();
  });

  it('hard: the arrow keys move the icon and the place is remembered', async () => {
    find('.b3')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    await page.whenStable();
    expect(JSON.parse(localStorage.getItem('bouch3ayb-place')!).x).toBeLessThan(1);
  });

  describe('the language of the site', () => {
    const left = () => parseFloat(find('.b3')!.style.left);

    it('easy: French on the right, Arabic on the left, and it follows a change at once', async () => {
      expect(left()).toBeGreaterThan(innerWidth / 2);
      setLanguage('ar');
      await page.whenStable();
      expect(left()).toBe(16);
      await click('.b3');
      expect(find('[role=dialog]')!.textContent).toContain('أنا بوشعيب');
      expect(find('[role=dialog]')!.textContent).not.toContain('Salam');
    });

    it('medium: tells the API that the site is in Arabic', async () => {
      setLanguage('ar');
      await page.whenStable();
      await click('.b3');
      await click('.trades button');
      const call = TestBed.inject(HttpTestingController).expectOne('/api/chat');
      expect(call.request.body).toMatchObject({ question: 'عندي تسرب ديال الما', site: 'ar' });
    });
  });

  describe('the tape', () => {
    const tapeIsOut = () => page.debugElement.query(By.directive(Model3d)).componentInstance.open();
    const mouse = async (type: string) => {
      find('.b3')!.dispatchEvent(new PointerEvent(type, { pointerType: 'mouse' }));
      await page.whenStable();
    };

    it('easy: comes out when the mouse is over the icon, and goes back after', async () => {
      expect(tapeIsOut()).toBe(false);
      await mouse('pointerenter');
      expect(tapeIsOut()).toBe(true);
      await mouse('pointerleave');
      expect(tapeIsOut()).toBe(false);
    });

    it('medium: does not come out by itself when the page opens', async () => {
      await new Promise((r) => setTimeout(r, 900));
      await page.whenStable();
      expect(tapeIsOut()).toBe(false);
    });

    it('medium: does not come out from the keyboard focus', async () => {
      const icon = find('.b3')!;
      vi.spyOn(icon, 'matches').mockReturnValue(true); // what a browser says when the focus came from the keyboard
      icon.dispatchEvent(new FocusEvent('focus'));
      await page.whenStable();
      expect(tapeIsOut()).toBe(false);
    });
  });
});
