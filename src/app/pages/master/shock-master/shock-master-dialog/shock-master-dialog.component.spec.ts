import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ShockMasterDialogComponent } from './shock-master-dialog.component';

describe('ShockMasterDialogComponent', () => {
  let component: ShockMasterDialogComponent;
  let fixture: ComponentFixture<ShockMasterDialogComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [ShockMasterDialogComponent]
    });
    fixture = TestBed.createComponent(ShockMasterDialogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
