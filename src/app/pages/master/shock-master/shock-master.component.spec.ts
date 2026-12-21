import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ShockMasterComponent } from './shock-master.component';

describe('ShockMasterComponent', () => {
  let component: ShockMasterComponent;
  let fixture: ComponentFixture<ShockMasterComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [ShockMasterComponent]
    });
    fixture = TestBed.createComponent(ShockMasterComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
