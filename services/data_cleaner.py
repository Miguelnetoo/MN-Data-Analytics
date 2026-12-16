
import pandas as pd
import numbers


def analyze_data(df):
    """Retorna informações básicas sobre a qualidade dos dados."""

    missing_by_column = df.isna().sum()

    return {
        "total_rows": int(len(df)),
        "total_columns": int(len(df.columns)),
        "total_missing": int(df.isna().sum().sum()),
        "total_duplicates": int(df.duplicated().sum()),
        "columns": [
            {
                "name": str(column),
                "type": str(df[column].dtype),
                "missing": int(missing_by_column[column]),
                "unique": int(df[column].nunique(dropna=True))
            }
            for column in df.columns
        ]
    }


def convert_numeric(value):
    """Converte números brasileiros e convencionais."""

    if pd.isna(value):
        return float("nan")

    if isinstance(value, numbers.Number):
        return float(value)

    text = str(value).strip()

    if not text:
        return float("nan")

    # Formato brasileiro: 1.500,50
    if "," in text and "." in text:
        if text.rfind(",") > text.rfind("."):
            text = text.replace(".", "").replace(",", ".")
        else:
            # Formato americano: 1,500.50
            text = text.replace(",", "")

    elif "," in text:
        text = text.replace(",", ".")

    try:
        return float(text)
    except ValueError:
        return float("nan")


def clean_data(df, action, column=None, strategy=None):
    """Executa um tratamento e devolve uma nova cópia dos dados."""

    cleaned = df.copy()

    if action == "remove_duplicates":

        cleaned = cleaned.drop_duplicates()

    elif action == "remove_empty_rows":

        # Considera células com apenas espaços como vazias.
        cleaned = cleaned.replace(
            r"^\s*$",
            pd.NA,
            regex=True
        )

        # Remove linhas totalmente vazias.
        cleaned = cleaned.dropna(how="all")

    elif action == "trim_text":

        for col in cleaned.select_dtypes(
            include=["object", "string"]
        ).columns:

            cleaned[col] = cleaned[col].apply(
                lambda value: value.strip()
                if isinstance(value, str)
                else value
            )

    elif action == "fill_missing":

        columns = [column] if column else list(cleaned.columns)

        for col in columns:

            if col not in cleaned.columns:
                raise ValueError(f"Coluna não encontrada: {col}")

            # Espaços em branco também são considerados ausentes.
            if (
                pd.api.types.is_object_dtype(cleaned[col])
                or pd.api.types.is_string_dtype(cleaned[col])
            ):
                cleaned[col] = cleaned[col].replace(
                    r"^\s*$",
                    pd.NA,
                    regex=True
                )

            if cleaned[col].isna().sum() == 0:
                continue

            method = strategy or "auto"

            if method == "drop":

                cleaned = cleaned.dropna(subset=[col])

            elif method == "zero":

                cleaned[col] = cleaned[col].fillna(0)

            elif method in ("mean", "median"):

                # Converte valores numéricos mesmo quando
                # o Pandas inicialmente reconhece a coluna como texto.
                converted = cleaned[col].apply(convert_numeric)

                original_values = cleaned[col].notna()
                invalid_values = original_values & converted.isna()

                if invalid_values.any():
                    raise ValueError(
                        f"A coluna {col} possui valores que não são numéricos."
                    )

                valid_values = converted.dropna()

                if valid_values.empty:
                    raise ValueError(
                        f"A coluna {col} não possui valores numéricos válidos."
                    )

                if method == "mean":
                    replacement = valid_values.mean()
                else:
                    replacement = valid_values.median()

                cleaned[col] = converted.fillna(replacement)

            elif method in ("mode", "auto"):

                modes = cleaned[col].mode(dropna=True)

                if not modes.empty:
                    cleaned[col] = cleaned[col].fillna(modes.iloc[0])

            else:

                raise ValueError(
                    "Método de preenchimento inválido."
                )

    else:

        raise ValueError("Operação de tratamento inválida.")

    return cleaned
