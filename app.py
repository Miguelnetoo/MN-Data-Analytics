
import io

import pandas as pd
from flask import Flask, jsonify, render_template, request, send_file

from services.data_cleaner import analyze_data, clean_data


app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 20 * 1024 * 1024

original_df = None
current_df = None


def read_csv_file(content):
    delimiters = [",", ";", "\t", "|"]
    encodings = ["utf-8-sig", "utf-8", "latin-1"]

    best_df = None
    best_columns = 0

    for encoding in encodings:
        for delimiter in delimiters:
            try:
                df = pd.read_csv(
                    io.BytesIO(content),
                    sep=delimiter,
                    encoding=encoding,
                    decimal=",",
                    skipinitialspace=True
                )

                # Remove espaços dos nomes das colunas.
                df.columns = [
                    str(column).strip()
                    for column in df.columns
                ]

                # Guarda a leitura que identificou mais colunas.
                if len(df.columns) > best_columns:
                    best_df = df
                    best_columns = len(df.columns)

            except Exception:
                continue

    if best_df is None or best_columns < 2:
        raise ValueError(
            "Não foi possível identificar as colunas do CSV. "
            "Verifique o separador e o cabeçalho do arquivo."
        )

    # Remove espaços em branco dos valores de texto.
    for column in best_df.select_dtypes(
        include=["object", "string"]
    ).columns:
        best_df[column] = best_df[column].apply(
            lambda value: value.strip()
            if isinstance(value, str)
            else value
        )

    print("COLUNAS IDENTIFICADAS:", best_df.columns.tolist())
    print("TIPOS IDENTIFICADOS:")
    print(best_df.dtypes)

    return best_df


def dataframe_preview(df, limit=100):
    preview = df.head(limit).copy()
    preview = preview.astype(object).where(pd.notna(preview), None)

    return {
        "columns": [str(column) for column in preview.columns],
        "rows": preview.to_dict(orient="records"),
        "showing": len(preview),
        "total": len(df)
    }


def response_data(message):
    return {
        "message": message,
        "analysis": analyze_data(current_df),
        "preview": dataframe_preview(current_df)
    }


@app.route("/")
def index():
    return render_template("index.html")


@app.route("/api/upload", methods=["POST"])
def upload():
    global original_df, current_df

    if "file" not in request.files:
        return jsonify({"error": "Selecione um arquivo CSV."}), 400

    file = request.files["file"]

    if not file.filename or not file.filename.lower().endswith(".csv"):
        return jsonify({"error": "Envie um arquivo CSV válido."}), 400

    try:
        content = file.read()

        if not content:
            return jsonify({"error": "O arquivo está vazio."}), 400

        df = read_csv_file(content)

        if df.empty and len(df.columns) == 0:
            return jsonify({"error": "CSV sem colunas."}), 400

        original_df = df.copy()
        current_df = df.copy()

        return jsonify(response_data("Arquivo enviado com sucesso!"))

    except Exception as error:
        return jsonify({"error": str(error)}), 400


@app.route("/api/data", methods=["GET"])
def get_data():
    if current_df is None:
        return jsonify({"error": "Envie um arquivo CSV primeiro."}), 400

    return jsonify(response_data("Dados carregados."))


@app.route("/api/clean", methods=["POST"])
def clean():
    global current_df

    if current_df is None:
        return jsonify({"error": "Envie um arquivo CSV primeiro."}), 400

    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({"error": "Envie um JSON válido."}), 400

    action = data.get("action")

    print("DADOS RECEBIDOS:", data)
    print("AÇÃO RECEBIDA:", repr(action))

    if not isinstance(action, str) or not action.strip():
        return jsonify({"error": "A operação não foi informada."}), 400

    try:
        cleaned = clean_data(
            current_df,
            action=action.strip(),
            column=data.get("column"),
            strategy=data.get("strategy")
        )

        current_df = cleaned

        return jsonify(response_data("Tratamento realizado com sucesso!"))

    except Exception as error:
        return jsonify({"error": str(error)}), 400


@app.route("/api/reset", methods=["POST"])
def reset():
    global current_df

    if original_df is None:
        return jsonify({"error": "Envie um arquivo CSV primeiro."}), 400

    current_df = original_df.copy()

    return jsonify(response_data("Dados restaurados."))


@app.route("/api/download", methods=["GET"])
def download():
    if current_df is None:
        return jsonify({"error": "Não há dados para exportar."}), 400

    output = io.BytesIO()

    csv_content = current_df.to_csv(
        index=False,
        sep=";",
        decimal=","
    )

    output.write(csv_content.encode("utf-8-sig"))
    output.seek(0)

    return send_file(
        output,
        mimetype="text/csv",
        as_attachment=True,
        download_name="mn_data_analytics_tratado.csv"
    )


@app.errorhandler(413)
def file_too_large(error):
    return jsonify({"error": "Arquivo maior que 20 MB."}), 413


if __name__ == "__main__":
    app.run(debug=True, use_reloader=False)
