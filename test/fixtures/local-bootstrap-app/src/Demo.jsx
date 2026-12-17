// Same markup for every scenario: button, alert, grid, dropdown (needs bootstrap JS)
export function Demo({ label }) {
  return (
    <div className="container py-3">
      <h5>{label}</h5>
      <div className="row g-2 mb-2">
        <div className="col-6"><div className="alert alert-success mb-0" id="alert">alert-success</div></div>
        <div className="col-6"><button className="btn btn-primary w-100" id="btn">btn-primary</button></div>
      </div>
      <div className="dropdown">
        <button className="btn btn-secondary dropdown-toggle" id="dd" type="button" data-bs-toggle="dropdown" aria-expanded="false">
          Dropdown
        </button>
        <ul className="dropdown-menu" id="ddmenu">
          <li><a className="dropdown-item" href="#">Pozycja 1</a></li>
          <li><a className="dropdown-item" href="#">Pozycja 2</a></li>
        </ul>
      </div>
      <i className="bi bi-heart-fill text-danger fs-3" id="icon"></i>
    </div>
  );
}
