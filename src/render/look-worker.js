// Works out the colours of the screen (look.js) beside the page, because they take about 0.1 s
import { chart } from './look.js';
onmessage = () => {
  const data = chart();
  postMessage(data, [data.buffer]);
};
