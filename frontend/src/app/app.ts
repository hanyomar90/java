import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { GtToastHost } from './ds';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, GtToastHost],
  template: `<router-outlet /><gt-toast-host />`,
})
export class App {}
