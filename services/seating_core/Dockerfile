FROM public.ecr.aws/lambda/python:3.12

WORKDIR ${LAMBDA_TASK_ROOT}

COPY pyproject.toml ./
COPY seating_core/ ./seating_core/

RUN pip install --no-cache-dir ortools>=9.11.0 pydantic>=2.10.0 boto3>=1.35.0 fastapi>=0.115.0 uvicorn>=0.34.0 reportlab>=4.2.0

CMD ["seating_core.lambda_handlers.solve_strategy_handler"]
