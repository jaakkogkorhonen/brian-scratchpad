package main

import (
	"database/sql"
	"encoding/json"
	"errors"
)

type odooOwner struct {
	UserID     int    `json:"userId"`
	EmployeeID int    `json:"employeeId"`
	CompanyID  int    `json:"companyId"`
	Employee   string `json:"employee"`
	Company    string `json:"company"`
}

func (o odooOwner) same(other odooOwner) bool {
	return o.UserID > 0 && o.EmployeeID > 0 && o.CompanyID > 0 && o.UserID == other.UserID && o.EmployeeID == other.EmployeeID && o.CompanyID == other.CompanyID
}

func currentOwner(db interface{ QueryRow(string, ...any) *sql.Row }) odooOwner {
	var raw string
	var o odooOwner
	if db.QueryRow("SELECT data FROM odoo_owner WHERE id=1").Scan(&raw) != nil || json.Unmarshal([]byte(raw), &o) != nil {
		return odooOwner{}
	}
	return o
}

func bindOwner(tx *sql.Tx, o odooOwner) error {
	if _, err := tx.Exec("CREATE TABLE IF NOT EXISTS odoo_owner(id INTEGER PRIMARY KEY CHECK(id=1),data TEXT NOT NULL)"); err != nil {
		return err
	}
	raw, _ := json.Marshal(o)
	if _, err := tx.Exec("INSERT OR IGNORE INTO odoo_owner VALUES(1,?)", string(raw)); err != nil {
		return err
	}
	if !o.same(currentOwner(tx)) {
		return errors.New("Odoo-tili ei vastaa työtilaa. Käytä omaa profiilia.")
	}
	_, err := tx.Exec("UPDATE odoo_owner SET data=? WHERE id=1", string(raw))
	return err
}
