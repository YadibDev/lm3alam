import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Conversation } from '../bouch3ayb/conversation';
import { setLanguage } from '../texts/texts';
import { LandingPage } from './landing-page';

describe('The landing page', () => {
  let page: ComponentFixture<LandingPage>;
  const all = (css: string) => [...page.nativeElement.querySelectorAll(css)] as HTMLElement[];

  beforeEach(async () => {
    // jsdom has no IntersectionObserver: Bouch3ayb in 3D simply never comes into view.
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
    setLanguage('fr');
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    page = TestBed.createComponent(LandingPage);
    await page.whenStable();
  });

  afterEach(() => vi.unstubAllGlobals());

  it('the example answers follow the price, never under the usual price', async () => {
    const amounts = () => all('.demo li .big').map((el) => el.textContent);
    expect(amounts()).toEqual(['150', '180', '50']);
    const range = all('.demo input')[0] as HTMLInputElement;
    range.value = '60';
    range.dispatchEvent(new Event('input'));
    await page.whenStable();
    expect(amounts()).toEqual(['100', '130', '50']);
  });

  it('a question opens the chat and is sent', async () => {
    all('.questions button')[0].click();
    expect(TestBed.inject(Conversation).isOpen()).toBe(true);
    const call = TestBed.inject(HttpTestingController).expectOne('/api/chat');
    expect(call.request.body.question).toBe('J’ai une fuite d’eau');
  });

  it('has one Bouch3ayb and each link once', async () => {
    const chat = TestBed.inject(Conversation);
    expect(chat.onPage()).toBe(true); // the fixed icon is away
    const links = all('a').map((a) => a.textContent!.trim() || a.getAttribute('aria-label'));
    expect(new Set(links).size).toBe(links.length);
    expect(all('app-language-button').length).toBe(1);
    expect(all('main h1').length).toBe(1);
    page.destroy();
    expect(chat.onPage()).toBe(false);
  });

  it('is all in Arabic on the Arabic site', async () => {
    setLanguage('ar');
    await page.whenStable();
    expect(all('h1')[0].textContent).toContain('المعلّم المناسب');
    setLanguage('fr');
  });
});
